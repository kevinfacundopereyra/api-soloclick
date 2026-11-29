/* import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProfessionalsModule } from './professionals/professionals.module';
import { UsersModule } from './users/users.module';
import { AppointmentsModule } from './appointments/appointments.module';

@Module({
  imports: [
    MongooseModule.forRoot(process.env.MONGO_URI || ),
    ProfessionalsModule,
    UsersModule,
    AppointmentsModule,
  ],
})
export class AppModule {} */

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ProfessionalsModule } from './professionals/professionals.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { UsersModule } from './users/users.module';
import { PaymentsModule } from './payments/payments.module';
import { ReviewsModule } from './reviews/reviews.module';
import { AuthModule } from './auth/auth.module';
import { ServicesModule } from './services/services.module';
import { JobRequestsModule } from './job-requests/job-requests.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      useFactory: () => {
        const uri = process.env.MONGO_URI;
        if (!uri) {
          throw new Error('MONGO_URI no está definida en el archivo .env');
        }
        return { uri };
      },
    }),
    ProfessionalsModule,
    ServicesModule,
    AuthModule,
    AppointmentsModule,
    UsersModule,
    PaymentsModule,
    ReviewsModule,
    JobRequestsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
