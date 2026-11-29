import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Service } from './schemas/service.schema';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';
import { Professional } from '../professionals/schemas/professional.schema';

const SERVICE_TEMPLATES: Record<
  string,
  Array<Pick<Service, 'name' | 'description' | 'price' | 'duration'>>
> = {
  Plomería: [
    {
      name: 'Visita técnica y diagnóstico',
      description:
        'Revisión de cañerías, pérdidas de agua, presión y presupuesto en domicilio.',
      price: 12000,
      duration: 45,
    },
    {
      name: 'Reparación de pérdidas y grifería',
      description:
        'Cambio de flexibles, válvulas, cueritos y reparación en cocina o baño.',
      price: 22000,
      duration: 60,
    },
  ],
  Electricidad: [
    {
      name: 'Revisión eléctrica y diagnóstico',
      description:
        'Detección de cortocircuitos, fugas a tierra y control de tablero.',
      price: 15000,
      duration: 45,
    },
    {
      name: 'Cambio de térmica, disyuntor o tomas',
      description:
        'Reemplazo de llaves térmicas, disyuntores, tomas y luminarias.',
      price: 25000,
      duration: 60,
    },
  ],
  'Servicio Técnico': [
    {
      name: 'Diagnóstico y limpieza de PC/Notebook',
      description:
        'Limpieza interna, cambio de pasta térmica y optimización general.',
      price: 18000,
      duration: 60,
    },
    {
      name: 'Formateo e instalación de sistema',
      description:
        'Instalación de Windows, drivers, Office y respaldo de información.',
      price: 20000,
      duration: 60,
    },
  ],
};

const WORKING_DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

type WorkingHours = Partial<
  Record<(typeof WORKING_DAYS)[number], { open?: string; close?: string }>
>;

export interface ServiceSeedSummary {
  professionalsChecked: number;
  professionalsUpdated: number;
  professionalReferencesNormalized: number;
  servicesCreated: number;
  totalServices: number;
}

@Injectable()
export class ServicesService implements OnModuleInit {
  private seedInProgress?: Promise<ServiceSeedSummary>;

  constructor(
    @InjectModel(Service.name)
    private readonly serviceModel: Model<Service>,
    @InjectModel(Professional.name)
    private readonly professionalModel: Model<Professional>,
  ) {}

  async onModuleInit(): Promise<void> {
    const summary = await this.seedAll();
    console.log(`[services-seed] ${JSON.stringify(summary)}`);
  }

  async seedAll(): Promise<ServiceSeedSummary> {
    if (!this.seedInProgress) {
      this.seedInProgress = this.seedEligibleProfessionals();
    }

    try {
      return await this.seedInProgress;
    } finally {
      this.seedInProgress = undefined;
    }
  }

  private async seedEligibleProfessionals(): Promise<ServiceSeedSummary> {
    const professionalReferencesNormalized =
      await this.normalizeProfessionalReferences();
    const professionals = await this.professionalModel
      .find({ specialty: { $in: Object.keys(SERVICE_TEMPLATES) } })
      .lean()
      .exec();
    const professionalsMissingHours = professionals.filter(
      (professional) =>
        !this.hasConfiguredWorkingHours(professional.workingHours),
    );
    let professionalsUpdated = 0;

    if (professionalsMissingHours.length > 0) {
      const leonardo = await this.professionalModel
        .findOne({ email: 'leonardo@gmail.com' })
        .lean()
        .exec();
      if (!leonardo?.workingHours) {
        throw new Error(
          'Cannot copy workingHours: Leonardo Vallejo was not found',
        );
      }

      for (const professional of professionalsMissingHours) {
        await this.professionalModel
          .updateOne(
            { _id: professional._id },
            {
              $set: {
                workingHours: leonardo.workingHours,
                'profile.workingHours':
                  leonardo.profile?.workingHours ?? leonardo.workingHours,
              },
            },
          )
          .exec();
        professionalsUpdated += 1;
      }
    }

    let servicesCreated = 0;
    for (const professional of professionals) {
      const serviceCount = await this.serviceModel
        .countDocuments({ professionalId: professional._id.toString() })
        .exec();
      if (serviceCount > 0) continue;

      const templates = SERVICE_TEMPLATES[professional.specialty];
      if (!templates) continue;
      await this.serviceModel.insertMany(
        templates.map((template) => ({
          ...template,
          professionalId: professional._id.toString(),
          category: professional.specialty,
          isActive: true,
        })),
      );
      servicesCreated += templates.length;
    }

    const totalServices = await this.serviceModel.countDocuments().exec();
    return {
      professionalsChecked: professionals.length,
      professionalsUpdated,
      professionalReferencesNormalized,
      servicesCreated,
      totalServices,
    };
  }

  private async normalizeProfessionalReferences(): Promise<number> {
    const nativeDb = this.serviceModel.db.db;
    if (!nativeDb) {
      throw new Error('MongoDB connection is not available');
    }

    const rawCollection = nativeDb.collection(
      this.serviceModel.collection.collectionName,
    );
    const objectIdReferences = await rawCollection
      .find({ professionalId: { $type: 'objectId' } })
      .project<{ _id: Types.ObjectId; professionalId: Types.ObjectId }>({
        _id: 1,
        professionalId: 1,
      })
      .toArray();

    if (objectIdReferences.length === 0) return 0;

    await rawCollection.bulkWrite(
      objectIdReferences.map((service) => ({
        updateOne: {
          filter: { _id: service._id },
          update: {
            $set: { professionalId: service.professionalId.toString() },
          },
        },
      })),
    );

    return objectIdReferences.length;
  }

  private hasConfiguredWorkingHours(workingHours?: WorkingHours): boolean {
    return (
      !!workingHours &&
      WORKING_DAYS.some(
        (day) => !!workingHours[day]?.open || !!workingHours[day]?.close,
      )
    );
  }

  // GET /services/my-services - Servicios del profesional logueado
  async getMyServices(professionalId: string): Promise<Service[]> {
    try {
      return await this.serviceModel.find({ professionalId }).exec();
    } catch (error) {
      throw new BadRequestException('Error retrieving services');
    }
  }

  // POST /services - Crear nuevo servicio
  async create(
    professionalId: string,
    createServiceDto: CreateServiceDto,
  ): Promise<Service> {
    try {
      const serviceData = {
        ...createServiceDto,
        professionalId,
        isActive: createServiceDto.isActive ?? true,
      };

      const service = new this.serviceModel(serviceData);
      return await service.save();
    } catch (error) {
      throw new BadRequestException('Error creating service: ' + error.message);
    }
  }

  // PUT /services/:id - Actualizar servicio
  async update(
    id: string,
    professionalId: string,
    updateServiceDto: UpdateServiceDto,
  ): Promise<Service> {
    try {
      const service = await this.serviceModel.findOneAndUpdate(
        { _id: id, professionalId }, // Solo puede actualizar sus propios servicios
        updateServiceDto,
        { new: true },
      );

      if (!service) {
        throw new NotFoundException('Service not found or not authorized');
      }

      return service;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException('Error updating service: ' + error.message);
    }
  }

  // DELETE /services/:id - Eliminar servicio
  async remove(id: string, professionalId: string): Promise<Service> {
    try {
      const service = await this.serviceModel.findOneAndDelete({
        _id: id,
        professionalId,
      });

      if (!service) {
        throw new NotFoundException('Service not found or not authorized');
      }

      return service;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException('Error deleting service: ' + error.message);
    }
  }

  // PATCH /services/:id/status - Cambiar estado activo/inactivo
  async updateStatus(
    id: string,
    professionalId: string,
    isActive: boolean,
  ): Promise<Service> {
    try {
      const service = await this.serviceModel.findOneAndUpdate(
        { _id: id, professionalId },
        { isActive },
        { new: true },
      );

      if (!service) {
        throw new NotFoundException('Service not found or not authorized');
      }

      return service;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(
        'Error updating service status: ' + error.message,
      );
    }
  }

  // GET /services/professional/:professionalId - Para clientes (ver servicios de un profesional)
  async getServicesByProfessional(professionalId: string): Promise<Service[]> {
    try {
      return await this.serviceModel
        .find({
          professionalId,
          isActive: true,
        })
        .exec();
    } catch (error) {
      throw new BadRequestException('Error retrieving professional services');
    }
  }

  // GET /services/category/:category - Para clientes (buscar por categoría)
  async getServicesByCategory(category: string): Promise<Service[]> {
    try {
      return await this.serviceModel
        .find({
          category,
          isActive: true,
        })
        .populate('professionalId', 'name email city specialty')
        .exec();
    } catch (error) {
      throw new BadRequestException('Error retrieving services by category');
    }
  }

  // GET /services/:id - Para clientes (ver servicio específico)
  async findById(id: string): Promise<Service> {
    try {
      const service = await this.serviceModel
        .findOne({
          _id: id,
          isActive: true,
        })
        .populate('professionalId', 'name email phone city specialty')
        .exec();

      if (!service) {
        throw new NotFoundException('Service not found');
      }

      return service;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException('Error retrieving service');
    }
  }
}
