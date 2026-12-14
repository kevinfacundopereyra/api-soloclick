import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CreateJobRequestDto } from './dto/create-job-request.dto';
import { CreateProposalDto } from './dto/create-proposal.dto';
import { FindJobRequestsQueryDto } from './dto/find-job-requests-query.dto';
import { UpdateJobRequestStatusDto } from './dto/update-job-request-status.dto';
import { JobRequestsService } from './job-requests.service';

@Controller('job-requests')
export class JobRequestsController {
  constructor(private readonly jobRequestsService: JobRequestsService) {}

  @Post()
  create(@Body() dto: CreateJobRequestDto) {
    return this.jobRequestsService.create(dto);
  }

  @Get()
  findAll(@Query() query: FindJobRequestsQueryDto) {
    return this.jobRequestsService.findAll(query);
  }

  @Get('client/:clientId')
  findByClient(@Param('clientId') clientId: string) {
    return this.jobRequestsService.findByClient(clientId);
  }

  @Post(':id/proposals')
  addProposal(@Param('id') id: string, @Body() dto: CreateProposalDto) {
    return this.jobRequestsService.addProposal(id, dto);
  }

  @Patch(':id/accept-proposal/:proposalId')
  acceptProposal(
    @Param('id') id: string,
    @Param('proposalId') proposalId: string,
  ) {
    return this.jobRequestsService.acceptProposal(id, proposalId);
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateJobRequestStatusDto,
  ) {
    return this.jobRequestsService.updateStatus(id, dto.status);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.jobRequestsService.remove(id);
  }
}
