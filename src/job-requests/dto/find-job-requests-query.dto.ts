import { IsEnum, IsOptional, IsString } from 'class-validator';
import {
  JobRequestStatus,
  JobRequestUrgency,
} from '../schemas/job-request.schema';

export class FindJobRequestsQueryDto {
  @IsOptional()
  @IsString()
  specialty?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsEnum(JobRequestStatus)
  status?: JobRequestStatus;

  @IsOptional()
  @IsEnum(JobRequestUrgency)
  urgency?: JobRequestUrgency;
}
