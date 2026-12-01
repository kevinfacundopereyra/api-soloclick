import { Type } from 'class-transformer';
import { IsArray, IsOptional, IsString, ValidateNested } from 'class-validator';

export class UserPaymentMethodDto {
  @IsString()
  cardNumber: string;

  @IsString()
  cardholderName: string;

  @IsString()
  expiryDate: string;

  @IsString()
  cvv: string;
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  profileImage?: string;

  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UserPaymentMethodDto)
  paymentMethods?: UserPaymentMethodDto[];
}
