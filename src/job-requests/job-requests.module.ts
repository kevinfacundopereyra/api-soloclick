import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  Professional,
  ProfessionalSchema,
} from '../professionals/schemas/professional.schema';
import { User, UserSchema } from '../users/schemas/user.schema';
import {
  JobRequest,
  JobRequestSchema,
} from './schemas/job-request.schema';
import { JobRequestsController } from './job-requests.controller';
import { JobRequestsService } from './job-requests.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: JobRequest.name, schema: JobRequestSchema },
      { name: User.name, schema: UserSchema },
      { name: Professional.name, schema: ProfessionalSchema },
    ]),
  ],
  controllers: [JobRequestsController],
  providers: [JobRequestsService],
  exports: [JobRequestsService],
})
export class JobRequestsModule {}
