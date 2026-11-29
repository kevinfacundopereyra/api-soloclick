import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Professional } from '../professionals/schemas/professional.schema';
import { Service } from './schemas/service.schema';
import { ServicesService } from './services.service';

describe('ServicesService seeding', () => {
  let service: ServicesService;
  let serviceModel: {
    db: {
      db: {
        collection: jest.Mock;
      };
    };
    collection: {
      collectionName: string;
    };
    rawCollection: {
      find: jest.Mock;
      bulkWrite: jest.Mock;
    };
    countDocuments: jest.Mock;
    insertMany: jest.Mock;
  };
  let professionalModel: {
    find: jest.Mock;
    findOne: jest.Mock;
    updateOne: jest.Mock;
  };

  const workingHours = {
    monday: { open: '09:00', close: '18:00' },
    tuesday: { open: '09:00', close: '18:00' },
    wednesday: { open: '09:00', close: '18:00' },
    thursday: { open: '09:00', close: '18:00' },
    friday: { open: '09:00', close: '18:00' },
    saturday: { open: '10:00', close: '15:00' },
    sunday: { open: '', close: '' },
  };

  const resolvedQuery = <T>(value: T) => ({
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(value),
  });

  beforeEach(async () => {
    const emptyCursor = {
      project: jest.fn().mockReturnThis(),
      toArray: jest.fn().mockResolvedValue([]),
    };
    const rawCollection = {
      find: jest.fn().mockReturnValue(emptyCursor),
      bulkWrite: jest.fn().mockResolvedValue({ modifiedCount: 0 }),
    };
    serviceModel = {
      db: {
        db: {
          collection: jest.fn().mockReturnValue(rawCollection),
        },
      },
      collection: {
        collectionName: 'services',
      },
      rawCollection,
      countDocuments: jest
        .fn()
        .mockReturnValue({ exec: jest.fn().mockResolvedValue(0) }),
      insertMany: jest.fn().mockResolvedValue([]),
    };
    professionalModel = {
      find: jest.fn().mockReturnValue(
        resolvedQuery([
          {
            _id: new Types.ObjectId('507f1f77bcf86cd799439011'),
            specialty: 'Plomería',
            workingHours,
          },
        ]),
      ),
      findOne: jest.fn().mockReturnValue(
        resolvedQuery({
          workingHours,
          profile: { workingHours },
        }),
      ),
      updateOne: jest.fn().mockReturnValue(resolvedQuery({ modifiedCount: 1 })),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ServicesService,
        { provide: getModelToken(Service.name), useValue: serviceModel },
        {
          provide: getModelToken(Professional.name),
          useValue: professionalModel,
        },
      ],
    }).compile();

    service = module.get<ServicesService>(ServicesService);
  });

  it('creates two specialty services only when a professional has none', async () => {
    serviceModel.countDocuments
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(0) })
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(2) });

    const summary = await service.seedAll();

    expect(serviceModel.insertMany).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          professionalId: '507f1f77bcf86cd799439011',
          name: 'Visita técnica y diagnóstico',
          category: 'Plomería',
          isActive: true,
        }),
        expect.objectContaining({
          professionalId: '507f1f77bcf86cd799439011',
          name: 'Reparación de pérdidas y grifería',
          category: 'Plomería',
          isActive: true,
        }),
      ]),
    );
    expect(summary).toEqual({
      professionalsChecked: 1,
      professionalsUpdated: 0,
      professionalReferencesNormalized: 0,
      servicesCreated: 2,
      totalServices: 2,
    });
  });

  it('copies Leonardo working hours when a professional has none', async () => {
    professionalModel.find.mockReturnValue(
      resolvedQuery([
        {
          _id: new Types.ObjectId('507f1f77bcf86cd799439011'),
          specialty: 'Plomería',
        },
      ]),
    );
    serviceModel.countDocuments
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(2) })
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(2) });

    const summary = await service.seedAll();

    expect(professionalModel.updateOne).toHaveBeenCalledWith(
      { _id: new Types.ObjectId('507f1f77bcf86cd799439011') },
      {
        $set: {
          workingHours,
          'profile.workingHours': workingHours,
        },
      },
    );
    expect(summary.professionalsUpdated).toBe(1);
    expect(serviceModel.insertMany).not.toHaveBeenCalled();
  });

  it('normalizes ObjectId references to the string format used in MongoDB', async () => {
    const serviceId = new Types.ObjectId('507f1f77bcf86cd799439012');
    const professionalId = new Types.ObjectId('507f1f77bcf86cd799439011');
    const cursor = {
      project: jest.fn().mockReturnThis(),
      toArray: jest
        .fn()
        .mockResolvedValue([{ _id: serviceId, professionalId }]),
    };
    serviceModel.rawCollection.find.mockReturnValue(cursor);
    serviceModel.countDocuments
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(2) })
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(2) });

    const summary = await service.seedAll();

    expect(serviceModel.rawCollection.bulkWrite).toHaveBeenCalledWith([
      {
        updateOne: {
          filter: { _id: serviceId },
          update: { $set: { professionalId: professionalId.toString() } },
        },
      },
    ]);
    expect(summary.professionalReferencesNormalized).toBe(1);
  });
});
