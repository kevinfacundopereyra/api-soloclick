import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Appointment } from '../appointments/schemas/appointment.schema';
import {
  JobRequest,
  ProposalStatus,
} from '../job-requests/schemas/job-request.schema';
import { Payment, PaymentDocument } from './schemas/payment.schema';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { MercadoPagoService } from '../mercado-pago/mercado-pago.service';

@Injectable()
export class PaymentsService {
  constructor(
    @InjectModel(Appointment.name)
    private readonly appointmentModel: Model<Appointment>,
    @InjectModel(JobRequest.name)
    private readonly jobRequestModel: Model<JobRequest>,
    @InjectModel(Payment.name)
    private readonly paymentModel: Model<PaymentDocument>,
    private readonly mercadoPagoService: MercadoPagoService,
  ) {}

  // Nuevo método para crear un pago y preferencia en Mercado Pago
  async createPayment(createPaymentDto: CreatePaymentDto): Promise<any> {
    // El DTO puede no tener 'title', así que lo manejamos como opcional.
    const { amount, appointmentId } = createPaymentDto;
    const parsedServiceDate = new Date(
      String(createPaymentDto.serviceDate ?? ''),
    );
    const serviceDate = Number.isNaN(parsedServiceDate.getTime())
      ? new Date().toISOString()
      : parsedServiceDate.toISOString();

    if (!amount || !appointmentId) {
      throw new BadRequestException(
        'Los campos "amount" y "appointmentId" son requeridos.',
      );
    }

    // 1. Buscar primero en turnos y luego en solicitudes de trabajo.
    const appointment = await this.appointmentModel.findById(appointmentId);

    const jobRequest = appointment
      ? null
      : await this.jobRequestModel.findById(appointmentId);

    if (!appointment && !jobRequest) {
      throw new NotFoundException(
        `No se encontró una cita ni solicitud con el ID: ${appointmentId}`,
      );
    }

    let paymentTitle: string;
    let paymentAmount: number;
    let professionalId: Types.ObjectId | string | undefined;
    let clientId: Types.ObjectId | string | undefined;
    let clientName = createPaymentDto.clientName;
    const paymentRecordId = new Types.ObjectId(appointmentId);

    if (appointment) {
      paymentTitle =
        appointment.services && appointment.services.length > 0
          ? appointment.services.join(', ')
          : 'Pago de Cita';
      paymentAmount = Number(appointment.totalPrice || amount);
      professionalId = appointment.professional;
      clientId = appointment.user || appointment.clientId;
    } else {
      const acceptedProposal =
        jobRequest!.proposals.find(
          (proposal) =>
            jobRequest!.acceptedProposal &&
            proposal._id?.toString() ===
              jobRequest!.acceptedProposal.toString(),
        ) ??
        jobRequest!.proposals.find(
          (proposal) => proposal.status === ProposalStatus.ACEPTADA,
        );

      paymentTitle = jobRequest!.title;
      paymentAmount = Number(acceptedProposal?.price ?? amount);
      professionalId =
        acceptedProposal?.professionalId ?? createPaymentDto.professionalId;
      clientId = jobRequest!.clientId;
      clientName = jobRequest!.clientName ?? clientName;
    }

    try {
      const preference = await this.mercadoPagoService.createPreference({
        id: appointmentId,
        title: paymentTitle,
        price: paymentAmount,
        quantity: 1,
        external_reference: appointmentId,
      });

      const commission = createPaymentDto.commission ?? 0;
      const netAmount =
        createPaymentDto.netAmount ?? paymentAmount - commission;

      const newPayment = new this.paymentModel({
        professionalId,
        appointmentId: paymentRecordId,
        clientId,
        clientName,
        serviceName: createPaymentDto.serviceName || paymentTitle,
        amount: paymentAmount,
        commission,
        netAmount,
        paymentMethod: createPaymentDto.paymentMethod || 'digital',
        status: 'pending',
        paymentDate: new Date(),
        serviceDate: new Date(serviceDate),
        mercadoPagoPreferenceId: preference.preferenceId,
        mercadoPagoInitPoint: preference.initPoint,
      });
      await newPayment.save();

      return {
        preference_id: preference.preferenceId,
        preference_url: preference.initPoint,
        status: 'pending',
      };
    } catch (error) {
      console.error('Error creando preferencia Mercado Pago:', error);
      throw new BadRequestException(
        'No se pudo crear la preferencia de pago con Mercado Pago.',
      );
    }
  }

  async refundPayment(paymentId: string) {
    // Simulación de reembolso
    return {
      status: 'refunded',
      paymentId,
      refundedAt: new Date(),
    };
  }

  async createFinalPayment(
    appointmentId: string,
    amount: number,
    userEmail: string,
  ) {
    // Simulación de pago final
    return {
      status: 'success',
      paymentId: 'simulated-final-' + appointmentId,
      amount,
      userEmail,
      type: 'final',
      createdAt: new Date(),
    };
  }

  // Método para obtener todos los pagos (para debugging)
  async getAllPayments(): Promise<Payment[]> {
    try {
      const payments = await this.paymentModel.find({}).limit(5);
      console.log(
        '🔍 SERVICE - Todos los pagos (primeros 5):',
        payments.length,
      );
      return payments;
    } catch (error) {
      console.error('Error getAllPayments:', error);
      return [];
    }
  }

  // Obtener todos los pagos de un profesional
  async getPaymentsByProfessional(professionalId: string): Promise<Payment[]> {
    return await this.paymentModel
      .find({ professionalId: new Types.ObjectId(professionalId) })
      .populate('clientId', 'name email')
      .populate('appointmentId', 'date status')
      .sort({ paymentDate: -1 })
      .exec();
  }

  // Obtener estadísticas de pagos de un profesional
  async getPaymentStatsByProfessional(professionalId: string) {
    const payments = await this.paymentModel
      .find({
        professionalId: new Types.ObjectId(professionalId),
        status: 'completed',
      })
      .exec();

    const totalEarnings = payments.reduce(
      (sum, payment) => sum + payment.netAmount,
      0,
    );
    const totalCommissions = payments.reduce(
      (sum, payment) => sum + payment.commission,
      0,
    );
    const totalPayments = payments.length;

    return {
      totalEarnings,
      totalCommissions,
      totalPayments,
      averagePayment: totalPayments > 0 ? totalEarnings / totalPayments : 0,
    };
  }

  // Obtener pagos por método de pago
  async getPaymentsByMethod(
    professionalId: string,
    paymentMethod: string,
  ): Promise<Payment[]> {
    return await this.paymentModel
      .find({
        professionalId: new Types.ObjectId(professionalId),
        paymentMethod,
      })
      .populate('clientId', 'name email')
      .populate('appointmentId', 'date status')
      .sort({ paymentDate: -1 })
      .exec();
  }

  // Obtener pagos por estado
  async getPaymentsByStatus(
    professionalId: string,
    status: string,
  ): Promise<Payment[]> {
    return await this.paymentModel
      .find({
        professionalId: new Types.ObjectId(professionalId),
        status,
      })
      .populate('clientId', 'name email')
      .populate('appointmentId', 'date status')
      .sort({ paymentDate: -1 })
      .exec();
  }

  // Obtener pagos por rango de fechas
  async getPaymentsByDateRange(
    professionalId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<Payment[]> {
    return await this.paymentModel
      .find({
        professionalId: new Types.ObjectId(professionalId),
        paymentDate: {
          $gte: startDate,
          $lte: endDate,
        },
      })
      .populate('clientId', 'name email')
      .populate('appointmentId', 'date status')
      .sort({ paymentDate: -1 })
      .exec();
  }

  // Método principal para obtener pagos y estadísticas del profesional autenticado
  async getMyPayments(professionalId: string) {
    try {
      if (!Types.ObjectId.isValid(professionalId)) {
        throw new BadRequestException('El ID del profesional no es válido.');
      }

      const professionalObjectId = new Types.ObjectId(professionalId);

      // 🚨 CORRECCIÓN CLAVE: Usamos .populate() para traer los datos del cliente.
      const allPayments = await this.paymentModel
        .find({
          $or: [{ professionalId: professionalObjectId }, { professionalId }],
        })
        // Asumimos que 'clientId' es la referencia al modelo 'User'
        // y queremos traer el campo 'name'.
        .populate('clientId', 'name email')
        .exec(); // Usar .exec() para asegurar que la promesa se ejecute

      console.log('🔍 SERVICE - Pagos encontrados:', allPayments.length);

      // Calcular stats (Tu lógica de cálculo se mantiene)
      // ... (El cálculo de fechas y las variables now, todayStart, etc.) ...
      const now = new Date();
      const todayStart = new Date(now.setHours(0, 0, 0, 0));
      // Nota: Al usar now.setHours(0,0,0,0) se modifica 'now'. Se recomienda clonar la fecha antes de usar setDate.
      const weekStart = new Date(
        new Date(now).setDate(now.getDate() - now.getDay()),
      ).setHours(0, 0, 0, 0);
      const monthStart = new Date(
        new Date(now).getFullYear(),
        now.getMonth(),
        1,
      );

      const completedPayments = allPayments.filter(
        (p) => p.status === 'completed',
      );
      const pendingPayments = allPayments.filter((p) => p.status === 'pending');

      const stats = {
        totalIncome: completedPayments.reduce(
          (sum, p) => sum + (p.netAmount || 0),
          0,
        ),
        thisMonth: completedPayments
          .filter((p) => p.paymentDate >= monthStart)
          .reduce((sum, p) => sum + (p.netAmount || 0), 0),
        thisWeek: completedPayments
          .filter((p) => p.paymentDate >= new Date(weekStart))
          .reduce((sum, p) => sum + (p.netAmount || 0), 0),
        today: completedPayments
          .filter((p) => p.paymentDate >= todayStart)
          .reduce((sum, p) => sum + (p.netAmount || 0), 0),
        totalCommissions: allPayments.reduce(
          (sum, p) => sum + (p.commission || 0),
          0,
        ),
        completedPayments: completedPayments.length,
        pendingPayments: pendingPayments.length,
        averageService:
          completedPayments.length > 0
            ? completedPayments.reduce(
                (sum, p) => sum + (p.netAmount || 0),
                0,
              ) / completedPayments.length
            : 0,
      };

      return {
        success: true,
        payments: allPayments,
        stats,
      };
    } catch (error) {
      console.error('❌ SERVICE Error:', error);
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw error;
    }
  }
}
