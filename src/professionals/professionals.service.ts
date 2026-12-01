/* import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Professional } from './schemas/professional.schema';
import { CreateProfessionalDto } from './dto/create-professional.dto';

@Injectable()
export class ProfessionalsService {
  constructor(
    @InjectModel('Professional')
    private readonly professionalModel: Model<Professional>,
  ) {}

  async findAll(): Promise<Professional[]> {
    return this.professionalModel.find().exec();
  }

  async create(
    createProfessionalDto: CreateProfessionalDto,
  ): Promise<Professional> {
    const createdProfessional = new this.professionalModel(
      createProfessionalDto,
    );
    return createdProfessional.save();
  }
}
 */

import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Professional } from './schemas/professional.schema';
import { User } from '../users/schemas/user.schema';
import { CreateProfessionalDto } from './dto/create-professional.dto';
import { UpdateProfessionalDto } from './dto/update-profile.dto';
import { ServicesService } from '../services/services.service';
import { CreateServiceDto } from '../services/dto/create-service.dto';
import * as jwt from 'jsonwebtoken';

const buildGeoJsonPointFromLocations = (
  locations?: Array<{ latitude: number; longitude: number }>,
): { type: 'Point'; coordinates: [number, number] } | undefined => {
  const primaryLocation = Array.isArray(locations) ? locations[0] : undefined;

  if (
    !primaryLocation ||
    !Number.isFinite(primaryLocation.latitude) ||
    !Number.isFinite(primaryLocation.longitude)
  ) {
    return undefined;
  }

  return {
    type: 'Point',
    coordinates: [
      Number(primaryLocation.longitude),
      Number(primaryLocation.latitude),
    ],
  };
};

@Injectable()
export class ProfessionalsService implements OnModuleInit {
  constructor(
    @InjectModel('Professional')
    private readonly professionalModel: Model<Professional>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
    private readonly servicesService: ServicesService,
  ) {}

  async onModuleInit(): Promise<void> {
    const nameCorrections: Array<[RegExp, string]> = [
      [/^Mat(?:í|i|\?+)as Ledesma$/i, 'Matías Ledesma'],
      [/^Nicol(?:á|a|\?+)s Cabrera$/i, 'Nicolás Cabrera'],
      [/^Agust(?:í|i|\?+)n Moyano$/i, 'Agustín Moyano'],
      [/^Tom(?:á|a|\?+)s Villalba$/i, 'Tomás Villalba'],
      [/^Juli(?:á|a|\?+)n Lucero$/i, 'Julián Lucero'],
    ];

    await Promise.all([
      this.professionalModel.updateMany(
        { specialty: { $regex: /^Plomer\?+a$/i } },
        { $set: { specialty: 'Plomería' } },
      ),
      this.professionalModel.updateMany(
        { specialty: { $regex: /^Servicio T\?+cnico$/i } },
        { $set: { specialty: 'Servicio Técnico' } },
      ),
      ...nameCorrections.map(([namePattern, correctedName]) =>
        this.professionalModel.updateMany(
          { name: { $regex: namePattern } },
          { $set: { name: correctedName } },
        ),
      ),
    ]);
  }

  async findAll(): Promise<Professional[]> {
    return this.professionalModel.find().exec();
  }

  async findByEmail(email: string): Promise<Professional | null> {
    try {
      return await this.professionalModel.findOne({ email }).exec();
    } catch (error) {
      throw new BadRequestException('Error finding professional by email');
    }
  }

  async findById(id: string): Promise<Professional> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('ID de profesional inválido');
    }
    const professional = await this.professionalModel.findById(id);
    if (!professional) {
      throw new NotFoundException('Professional not found');
    }
    return professional;
  }

  // 09/10 Brian para filtrar profesionales por especialidad
  async findBySpecialty(specialty: string): Promise<Professional[]> {
    const professionals = await this.professionalModel.find({ specialty });
    if (!professionals || professionals.length === 0) {
      throw new NotFoundException(
        'No professionals found for the given specialty',
      );
    }
    return professionals;
  }

  // 15/10 Filtrar profesionales por modalidad (local/home)
  async findByModality(modality: 'local' | 'home'): Promise<Professional[]> {
    const professionals = await this.professionalModel.find({ modality });
    if (!professionals || professionals.length === 0) {
      throw new NotFoundException(
        'No professionals found for the given modality',
      );
    }
    return professionals;
  }

  // 15/10 Filtrar profesionales por especialidad y modalidad
  async findBySpecialtyAndModality(
    specialty: string,
    modality: 'local' | 'home',
  ): Promise<Professional[]> {
    const professionals = await this.professionalModel.find({
      specialty,
      modality,
    });
    if (!professionals || professionals.length === 0) {
      throw new NotFoundException(
        'No professionals found for the given specialty and modality',
      );
    }
    return professionals;
  }

  async create(
    createProfessionalDto: CreateProfessionalDto,
  ): Promise<{ professional: Professional; token: string }> {
    try {
      // Verificar si el email ya existe (si se proporciona)
      if (createProfessionalDto.email) {
        const existingProfessional = await this.professionalModel.findOne({
          email: createProfessionalDto.email,
        });
        if (existingProfessional) {
          throw new ConflictException('Email already exists');
        }
      }

      // Asignar automáticamente userType como 'profesional' y appointmentDuration por defecto
      const professionalData = {
        ...createProfessionalDto,
        userType: 'profesional',
        appointmentDuration: createProfessionalDto.appointmentDuration || 60,
      };

      const syncedLocation =
        createProfessionalDto.location ??
        buildGeoJsonPointFromLocations(createProfessionalDto.locations);

      if (syncedLocation) {
        professionalData.location = syncedLocation;
      }

      const professional = new this.professionalModel(professionalData);
      const savedProfessional = await professional.save();

      // Crear servicios asociadas al profesional si se enviaron
      if (
        createProfessionalDto.services &&
        createProfessionalDto.services.length
      ) {
        const servicesToCreate = createProfessionalDto.services.map(
          (service): CreateServiceDto => ({
            name: service.name,
            description: service.description,
            price: service.price,
            duration: service.duration,
            category: service.category,
            isActive: true,
          }),
        );

        await Promise.all(
          servicesToCreate.map((service) =>
            this.servicesService.create(String(savedProfessional._id), service),
          ),
        );
      }

      // Generar token JWT después del registro exitoso
      const token = jwt.sign(
        {
          sub: savedProfessional._id,
          name: savedProfessional.name,
          userType: savedProfessional.userType,
          email: savedProfessional.email,
        },
        process.env.JWT_SECRET || 'default_secret',
        { expiresIn: '1d' },
      );

      return { professional: savedProfessional, token };
    } catch (error: any) {
      if (error instanceof ConflictException) {
        throw error;
      }
      throw new BadRequestException(
        'Error creating professional: ' +
          (error instanceof Error ? error.message : String(error)),
      );
    }
  }

  async update(
    id: string,
    updateProfessionalDto: CreateProfessionalDto,
  ): Promise<Professional> {
    const updated = await this.professionalModel.findByIdAndUpdate(
      id,
      updateProfessionalDto,
      { new: true },
    );
    if (!updated) {
      throw new NotFoundException('Professional not found');
    }
    return updated;
  }

  async remove(id: string): Promise<Professional> {
    const deleted = await this.professionalModel.findByIdAndDelete(id);
    if (!deleted) {
      throw new NotFoundException('Professional not found');
    }
    return deleted;
  }

  // Método para obtener el perfil del profesional logueado
  async getProfile(id: string, email?: string): Promise<Professional> {
    try {
      const professional = await this.findProfessionalForProfile(id, email);
      if (!professional) {
        throw new NotFoundException('Professional not found');
      }
      return professional;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException('Error retrieving profile');
    }
  }

  // Método para actualizar el perfil del profesional
  async updateProfile(
    id: string,
    updateProfileDto: UpdateProfessionalDto,
    email?: string,
  ): Promise<Professional> {
    try {
      console.log('📝 Iniciando updateProfile con ID:', id);
      console.log('📝 updateProfileDto:', updateProfileDto);

      const professional = await this.findProfessionalForProfile(id, email);
      if (!professional) {
        throw new NotFoundException('Professional not found');
      }

      const updateSetData: any = {};
      const updatePushData: any = {};
      const mediaUpdate: { profileImage?: string; images?: string[] } = {};

      // Actualizar campos directos del perfil
      const profileImage =
        updateProfileDto.profileImage ?? updateProfileDto.avatar;
      if (profileImage !== undefined) {
        updateSetData.profileImage = profileImage;
        mediaUpdate.profileImage = profileImage;
      }
      if (updateProfileDto.description !== undefined) {
        updateSetData.description = updateProfileDto.description;
      }
      if (updateProfileDto.address !== undefined) {
        updateSetData.address = updateProfileDto.address;
      }
      if (updateProfileDto.workingHours) {
        updateSetData.workingHours = updateProfileDto.workingHours;
      }
      if (updateProfileDto.images !== undefined) {
        updateSetData.images = updateProfileDto.images;
        mediaUpdate.images = updateProfileDto.images;
      }
      if (updateProfileDto.location) {
        updateSetData.location = updateProfileDto.location;
      }
      if (Array.isArray(updateProfileDto.locations)) {
        updateSetData.locations = updateProfileDto.locations;
        const syncedLocation = buildGeoJsonPointFromLocations(
          updateProfileDto.locations,
        );
        if (syncedLocation) {
          updateSetData.location = syncedLocation;
        }
      }

      // Manejar métodos de pago
      if (
        updateProfileDto.paymentMethods &&
        updateProfileDto.paymentMethods.length > 0
      ) {
        console.log(
          '💳 Agregando métodos de pago:',
          updateProfileDto.paymentMethods.length,
        );
        const paymentMethodsWithDate = updateProfileDto.paymentMethods.map(
          (method) => ({
            ...method,
            savedAt: new Date(),
          }),
        );
        updatePushData.paymentMethods = { $each: paymentMethodsWithDate };
        console.log('💳 Métodos de pago a guardar:', paymentMethodsWithDate);
      }

      // Verificar si el perfil está completo
      const isComplete = !!(
        (updateProfileDto.description || professional.description) &&
        (updateProfileDto.address || professional.address) &&
        (updateProfileDto.workingHours || professional.workingHours)
      );
      updateSetData.profileCompleted = isComplete;

      // Construir la query de actualización
      const updateQuery: any = { $set: updateSetData };
      if (Object.keys(updatePushData).length > 0) {
        updateQuery.$push = updatePushData;
      }

      console.log(
        '🔄 Ejecutando update con query:',
        JSON.stringify(updateQuery, null, 2),
      );

      const updated = await this.professionalModel.findByIdAndUpdate(
        professional._id,
        updateQuery,
        { new: true },
      );

      if (!updated) {
        console.error('❌ Professional no encontrado con ID:', id);
        throw new NotFoundException('Professional not found');
      }

      if (Object.keys(mediaUpdate).length > 0) {
        const userUpdate = {
          $set: {
            profileImage: updated.profileImage ?? '',
            images: updated.images ?? [],
          },
        };
        const userIds = updated.userId
          ? [updated.userId, updated._id]
          : [updated._id];
        let userSynced = false;
        for (const userId of userIds) {
          const user = await this.userModel
            .findByIdAndUpdate(userId, userUpdate, {
              new: true,
              runValidators: true,
            })
            .exec();
          if (user) {
            userSynced = true;
            break;
          }
        }

        if (!userSynced && updated.email) {
          await this.userModel
            .findOneAndUpdate(
              { email: updated.email },
              userUpdate,
              { new: true, runValidators: true },
            )
            .exec();
        }
      }

      console.log('✅ Professional actualizado:', updated._id);
      return updated;
    } catch (error) {
      console.error('❌ Error en updateProfile:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(
        'Error updating profile: ' +
          (error instanceof Error ? error.message : String(error)),
      );
    }
  }

  private async findProfessionalForProfile(
    id: string,
    email?: string,
  ): Promise<Professional | null> {
    if (Types.ObjectId.isValid(id)) {
      const professionalById = await this.professionalModel.findById(id);
      if (professionalById) {
        return professionalById;
      }

      const professionalByUserId = await this.professionalModel
        .findOne({ userId: id })
        .exec();
      if (professionalByUserId) {
        return professionalByUserId;
      }
    }

    if (email) {
      return this.professionalModel.findOne({ email }).exec();
    }

    return null;
  }

  // Método para subir imágenes al perfil
  async uploadProfileImages(id: string, files: any[]): Promise<Professional> {
    try {
      // Aquí deberías implementar la lógica para subir archivos
      // Por ahora, simularemos que los archivos se suben y devolvemos URLs
      const imageUrls = files.map((file) => `/uploads/${file.filename}`);

      const updated = await this.professionalModel.findByIdAndUpdate(
        id,
        {
          $push: { images: { $each: imageUrls } },
        },
        { new: true },
      );

      if (!updated) {
        throw new NotFoundException('Professional not found');
      }

      return updated;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(
        'Error uploading images: ' +
          (error instanceof Error ? error.message : String(error)),
      );
    }
  }
}
