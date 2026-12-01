import { Module } from '@nestjs/common';
import { ProfessionalsService } from './professionals.service';
import { ProfessionalsController } from './professionals.controller';
import { MongooseModule } from '@nestjs/mongoose';
import {
  Professional,
  ProfessionalSchema,
} from './schemas/professional.schema';
import { User, UserSchema } from '../users/schemas/user.schema';
import { ServicesModule } from '../services/services.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Professional.name, schema: ProfessionalSchema },
      { name: User.name, schema: UserSchema },
    ]),
    ServicesModule,
  ],
  providers: [ProfessionalsService],
  controllers: [ProfessionalsController],
  exports: [ProfessionalsService], // ← Exportar el servicio para que otros módulos puedan usarlo
})
export class ProfessionalsModule {}
