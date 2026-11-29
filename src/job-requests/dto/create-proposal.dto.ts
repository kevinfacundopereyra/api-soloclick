import {
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateProposalDto {
  @IsMongoId()
  professionalId: string;

  @IsString()
  professionalName: string;

  @IsOptional()
  @IsString()
  professionalSpecialty?: string;

  @IsNumber()
  price: number;

  @IsString()
  message: string;
}
