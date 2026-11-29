import { IsEnum } from 'class-validator';

export enum JobRequestFinalStatus {
  FINALIZADA = 'FINALIZADA',
  CANCELADA = 'CANCELADA',
}

export class UpdateJobRequestStatusDto {
  @IsEnum(JobRequestFinalStatus)
  status: JobRequestFinalStatus;
}
