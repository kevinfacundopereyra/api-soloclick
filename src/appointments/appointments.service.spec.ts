import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { AppointmentService } from './appointments.service';
import { Appointment } from './schemas/appointment.schema';
import { Professional } from '../professionals/schemas/professional.schema';
import { User } from '../users/schemas/user.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { Types } from 'mongoose';

describe('AppointmentsService', () => {
  let service: AppointmentService;
  let appointmentModel: { find: jest.Mock };
  let appointmentQuery: { populate: jest.Mock; exec: jest.Mock };

  beforeEach(async () => {
    appointmentQuery = {
      populate: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([]),
    };
    appointmentModel = {
      find: jest.fn().mockReturnValue(appointmentQuery),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AppointmentService,
        {
          provide: getModelToken(Appointment.name),
          useValue: appointmentModel,
        },
        {
          provide: getModelToken(Professional.name),
          useValue: {},
        },
        {
          provide: getModelToken(User.name),
          useValue: {},
        },
        {
          provide: NotificationsService,
          useValue: {
            notifyProfessional: jest.fn(),
            notifyUser: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<AppointmentService>(AppointmentService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('filters a professional agenda by string and ObjectId values', async () => {
    const professionalId = '507f1f77bcf86cd799439011';

    await service.findByProfessional(professionalId);

    const [filter] = appointmentModel.find.mock.calls[0] as [
      { $or: Array<Record<string, unknown>> },
    ];
    expect(filter.$or).toEqual(
      expect.arrayContaining([
        { professional: professionalId },
        { professional: new Types.ObjectId(professionalId) },
        {
          $expr: {
            $eq: [{ $toString: '$professional' }, professionalId],
          },
        },
      ]),
    );
    expect(appointmentQuery.populate).toHaveBeenCalledWith(
      'user',
      'name email phone',
    );
    expect(appointmentQuery.populate).toHaveBeenCalledWith(
      'clientId',
      'name email phone',
    );
    expect(appointmentQuery.populate).toHaveBeenCalledWith(
      'services',
      'name title price duration',
    );
  });

  it('filters findAll when a professionalId query parameter is provided', async () => {
    await service.findAll('507f1f77bcf86cd799439011');

    expect(appointmentModel.find).toHaveBeenCalledWith(
      expect.objectContaining({ $or: expect.any(Array) }),
    );
  });

  it('populates client and service details when listing client appointments', async () => {
    await service.findByClient('507f1f77bcf86cd799439011');

    expect(appointmentQuery.populate).toHaveBeenCalledWith(
      'user',
      'name email phone',
    );
    expect(appointmentQuery.populate).toHaveBeenCalledWith(
      'clientId',
      'name email phone',
    );
    expect(appointmentQuery.populate).toHaveBeenCalledWith(
      'services',
      'name title price duration',
    );
  });
});
