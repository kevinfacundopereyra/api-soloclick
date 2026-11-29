import {
  IsEnum,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { JobRequestUrgency } from '../schemas/job-request.schema';

class JobRequestCoordinatesDto {
  @IsNumber()
  lat: number;

  @IsNumber()
  lng: number;
}

export class CreateJobRequestDto {
  @IsMongoId()
  clientId: string;

  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsString()
  category: string;

  @IsString()
  location: string;

  @IsOptional()
  @IsNumber()
  lat?: number;

  @IsOptional()
  @IsNumber()
  lng?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => JobRequestCoordinatesDto)
  coordinates?: JobRequestCoordinatesDto;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsEnum(JobRequestUrgency)
  urgency?: JobRequestUrgency;

  @IsOptional()
  @IsNumber()
  budgetCliente?: number;

  @IsOptional()
  @IsString()
  clientPhone?: string;
}
