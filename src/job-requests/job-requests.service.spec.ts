import { BadRequestException } from '@nestjs/common';
import { Model } from 'mongoose';
import { Professional } from '../professionals/schemas/professional.schema';
import { User } from '../users/schemas/user.schema';
import { JobRequestsService } from './job-requests.service';
import { JobRequest, JobRequestStatus } from './schemas/job-request.schema';

describe('JobRequestsService', () => {
  let service: JobRequestsService;
  let jobRequestModel: {
    find: jest.Mock;
    findById: jest.Mock;
    findOneAndUpdate: jest.Mock;
  };
  let professionalModel: { findById: jest.Mock };

  beforeEach(() => {
    jobRequestModel = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        populate: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue([]),
      }),
      findById: jest.fn(),
      findOneAndUpdate: jest.fn(),
    };
    professionalModel = { findById: jest.fn() };
    service = new JobRequestsService(
      jobRequestModel as unknown as Model<JobRequest>,
      {} as Model<User>,
      professionalModel as unknown as Model<Professional>,
    );
  });

  it('filters by specialty without case or accent sensitivity', async () => {
    await service.findAll({ specialty: 'plomeria' });

    const [filter] = jobRequestModel.find.mock.calls[0] as [
      { category: RegExp },
    ];
    expect(filter.category.test('Plomería')).toBe(true);
    expect(filter.category.test('Electricidad')).toBe(false);
  });

  it('rejects proposals when the professional specialty differs from the request', async () => {
    professionalModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ specialty: 'Electricidad' }),
    });
    jobRequestModel.findById.mockReturnValue({
      select: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue({ category: 'Plomería' }),
    });

    await expect(
      service.addProposal('507f1f77bcf86cd799439011', {
        professionalId: '507f1f77bcf86cd799439012',
        professionalName: 'Profesional',
        price: 100,
        message: 'Presupuesto',
      }),
    ).rejects.toThrow(
      new BadRequestException(
        'Solo podés enviar presupuestos a solicitudes de tu misma especialidad',
      ),
    );

    expect(jobRequestModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('allows matching specialties regardless of accents or case', async () => {
    professionalModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ specialty: 'plomeria' }),
    });
    jobRequestModel.findById.mockReturnValue({
      select: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue({
        category: 'Plomería',
        status: JobRequestStatus.ABIERTA,
      }),
    });
    jobRequestModel.findOneAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ _id: 'request-id' }),
    });

    await service.addProposal('507f1f77bcf86cd799439011', {
      professionalId: '507f1f77bcf86cd799439012',
      professionalName: 'Profesional',
      price: 100,
      message: 'Presupuesto',
    });

    expect(jobRequestModel.findOneAndUpdate).toHaveBeenCalled();
  });
});
