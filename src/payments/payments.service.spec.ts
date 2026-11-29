import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Appointment } from '../appointments/schemas/appointment.schema';
import {
  JobRequest,
  ProposalStatus,
} from '../job-requests/schemas/job-request.schema';
import { MercadoPagoService } from '../mercado-pago/mercado-pago.service';
import { Payment } from './schemas/payment.schema';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { NotFoundException } from '@nestjs/common';

describe('PaymentsService', () => {
  let service: PaymentsService;
  let paymentModel: jest.Mock;
  let appointmentModel: { findById: jest.Mock };
  let jobRequestModel: { findById: jest.Mock };
  let mercadoPagoService: { createPreference: jest.Mock };

  const appointmentId = new Types.ObjectId('507f1f77bcf86cd799439011');
  const appointment = {
    _id: appointmentId,
    services: ['Plomería'],
    totalPrice: 100,
    professional: new Types.ObjectId('507f1f77bcf86cd799439012'),
    user: new Types.ObjectId('507f1f77bcf86cd799439013'),
  };

  beforeEach(async () => {
    appointmentModel = {
      findById: jest.fn().mockResolvedValue(appointment),
    };
    jobRequestModel = {
      findById: jest.fn().mockResolvedValue(null),
    };
    paymentModel = jest.fn().mockImplementation(() => ({
      save: jest.fn().mockResolvedValue(undefined),
    }));
    mercadoPagoService = {
      createPreference: jest.fn().mockResolvedValue({
        preferenceId: 'preference-id',
        initPoint: 'https://example.test/preference',
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        {
          provide: getModelToken(Appointment.name),
          useValue: appointmentModel,
        },
        {
          provide: getModelToken(JobRequest.name),
          useValue: jobRequestModel,
        },
        {
          provide: getModelToken(Payment.name),
          useValue: paymentModel,
        },
        { provide: MercadoPagoService, useValue: mercadoPagoService },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const paymentDto: CreatePaymentDto = {
    appointmentId: appointmentId.toString(),
    amount: 100,
  };

  it.each([
    ['missing', undefined],
    ['invalid', 'not-a-date'],
  ])(
    'defaults a %s serviceDate to the current time',
    async (_, serviceDate) => {
      const now = new Date('2026-01-02T03:04:05.000Z');
      jest.useFakeTimers().setSystemTime(now);

      await service.createPayment({
        ...paymentDto,
        ...(serviceDate === undefined ? {} : { serviceDate }),
      });

      expect(paymentModel).toHaveBeenCalledWith(
        expect.objectContaining({ serviceDate: now }),
      );
    },
  );

  it('creates a preference and payment from an accepted job request', async () => {
    const jobRequestId = new Types.ObjectId('507f1f77bcf86cd799439014');
    const proposalId = new Types.ObjectId('507f1f77bcf86cd799439015');
    const professionalId = new Types.ObjectId('507f1f77bcf86cd799439016');
    const clientId = new Types.ObjectId('507f1f77bcf86cd799439017');
    appointmentModel.findById.mockResolvedValue(null);
    jobRequestModel.findById.mockResolvedValue({
      _id: jobRequestId,
      title: 'Reparación de cañería',
      clientId,
      clientName: 'Cliente',
      acceptedProposal: proposalId,
      proposals: [
        {
          _id: proposalId,
          professionalId,
          price: 250,
          status: ProposalStatus.ACEPTADA,
        },
      ],
    });

    await service.createPayment({
      ...paymentDto,
      appointmentId: jobRequestId.toString(),
    });

    expect(appointmentModel.findById).toHaveBeenCalledWith(
      jobRequestId.toString(),
    );
    expect(jobRequestModel.findById).toHaveBeenCalledWith(
      jobRequestId.toString(),
    );
    expect(mercadoPagoService.createPreference).toHaveBeenCalledWith(
      expect.objectContaining({
        id: jobRequestId.toString(),
        title: 'Reparación de cañería',
        price: 250,
      }),
    );
    expect(paymentModel).toHaveBeenCalledWith(
      expect.objectContaining({
        appointmentId: jobRequestId,
        professionalId,
        clientId,
        amount: 250,
      }),
    );
  });

  it('falls back to dto.amount when the job request has no accepted proposal', async () => {
    const jobRequestId = new Types.ObjectId('507f1f77bcf86cd799439018');
    const professionalId = new Types.ObjectId('507f1f77bcf86cd799439019');
    appointmentModel.findById.mockResolvedValue(null);
    jobRequestModel.findById.mockResolvedValue({
      _id: jobRequestId,
      title: 'Pintura',
      clientId: new Types.ObjectId('507f1f77bcf86cd799439020'),
      proposals: [],
    });

    await service.createPayment({
      ...paymentDto,
      appointmentId: jobRequestId.toString(),
      professionalId: professionalId.toString(),
      amount: 180,
    });

    expect(mercadoPagoService.createPreference).toHaveBeenCalledWith(
      expect.objectContaining({ price: 180 }),
    );
    expect(paymentModel).toHaveBeenCalledWith(
      expect.objectContaining({
        professionalId: professionalId.toString(),
        amount: 180,
      }),
    );
  });

  it('throws NotFoundException only when neither model has the ID', async () => {
    appointmentModel.findById.mockResolvedValue(null);

    await expect(service.createPayment(paymentDto)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(jobRequestModel.findById).toHaveBeenCalledWith(
      paymentDto.appointmentId,
    );
  });
});
