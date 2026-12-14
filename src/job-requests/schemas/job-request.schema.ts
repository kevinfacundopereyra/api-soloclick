import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export enum JobRequestUrgency {
  BAJA = 'BAJA',
  MEDIA = 'MEDIA',
  ALTA = 'ALTA',
  URGENTE = 'URGENTE',
}

export enum JobRequestStatus {
  ABIERTA = 'ABIERTA',
  ASIGNADA = 'ASIGNADA',
  FINALIZADA = 'FINALIZADA',
  CANCELADA = 'CANCELADA',
}

export enum ProposalStatus {
  PENDIENTE = 'PENDIENTE',
  ACEPTADA = 'ACEPTADA',
  RECHAZADA = 'RECHAZADA',
}

@Schema()
export class JobRequestProposal {
  _id?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Professional', required: true })
  professionalId: Types.ObjectId;

  @Prop({ required: true })
  professionalName: string;

  @Prop()
  professionalSpecialty?: string;

  @Prop({ type: Number, required: true })
  price: number;

  @Prop({ required: true })
  message: string;

  @Prop({
    type: String,
    enum: Object.values(ProposalStatus),
    default: ProposalStatus.PENDIENTE,
  })
  status: ProposalStatus;

  @Prop({ type: Date, default: Date.now })
  createdAt: Date;
}

export const JobRequestProposalSchema =
  SchemaFactory.createForClass(JobRequestProposal);

@Schema({ timestamps: true })
export class JobRequest extends Document {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  clientId: Types.ObjectId;

  @Prop({ required: true })
  clientName: string;

  @Prop({ type: String })
  clientPhone?: string;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  description: string;

  @Prop({ required: true })
  category: string;

  @Prop({ required: true })
  location: string;

  @Prop({ type: Number })
  lat?: number;

  @Prop({ type: Number })
  lng?: number;

  @Prop({ type: { lat: Number, lng: Number } })
  coordinates?: { lat: number; lng: number };

  @Prop({
    type: String,
    enum: Object.values(JobRequestUrgency),
    default: JobRequestUrgency.MEDIA,
  })
  urgency: JobRequestUrgency;

  @Prop({ type: Number })
  budgetCliente?: number;

  @Prop({
    type: String,
    enum: Object.values(JobRequestStatus),
    default: JobRequestStatus.ABIERTA,
  })
  status: JobRequestStatus;

  @Prop({ type: [JobRequestProposalSchema], default: [] })
  proposals: JobRequestProposal[];

  @Prop({ type: Types.ObjectId })
  acceptedProposal?: Types.ObjectId;

  @Prop({
    type: Date,
    default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
  })
  expiresAt?: Date;
}

export const JobRequestSchema = SchemaFactory.createForClass(JobRequest);
