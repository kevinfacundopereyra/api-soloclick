import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { CreateJobRequestDto } from './dto/create-job-request.dto';
import { CreateProposalDto } from './dto/create-proposal.dto';
import { FindJobRequestsQueryDto } from './dto/find-job-requests-query.dto';
import {
  JobRequest,
  JobRequestStatus,
  ProposalStatus,
} from './schemas/job-request.schema';
import { UpdateJobRequestStatusDto } from './dto/update-job-request-status.dto';
import { User } from '../users/schemas/user.schema';
import { Professional } from '../professionals/schemas/professional.schema';

const ACCENTED_CHARACTERS: Record<string, string> = {
  a: 'aáàâäãåāăą',
  c: 'cçćĉč',
  d: 'dďđ',
  e: 'eéèêëēĕėęě',
  g: 'gĝğġģ',
  h: 'hĥħ',
  i: 'iíìîïĩīĭįı',
  j: 'jĵ',
  k: 'kķ',
  l: 'lĺļľŀł',
  n: 'nñńņň',
  o: 'oóòôöõøōŏő',
  r: 'rŕŗř',
  s: 'sśŝşš',
  t: 'tţťŧ',
  u: 'uúùûüũūŭůűų',
  w: 'wŵ',
  y: 'yýÿŷ',
  z: 'zźżž',
};

function createAccentInsensitiveRegex(value: string): RegExp {
  const pattern = value
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split('')
    .map((character) => {
      const variants = ACCENTED_CHARACTERS[character.toLowerCase()];
      if (variants) return `[${variants}]`;
      return character.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('');

  return new RegExp(`^${pattern}$`, 'i');
}

@Injectable()
export class JobRequestsService {
  constructor(
    @InjectModel(JobRequest.name)
    private readonly jobRequestModel: Model<JobRequest>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
    @InjectModel(Professional.name)
    private readonly professionalModel: Model<Professional>,
  ) {}

  async create(dto: CreateJobRequestDto): Promise<JobRequest> {
    const client = await this.userModel.findById(dto.clientId).exec();
    if (!client) {
      throw new NotFoundException('Client not found');
    }

    return this.jobRequestModel.create({
      ...dto,
      lat: dto.lat ?? dto.coordinates?.lat,
      lng: dto.lng ?? dto.coordinates?.lng,
      clientId: new Types.ObjectId(dto.clientId),
      clientName: client.name,
      clientPhone: dto.clientPhone,
    });
  }

  async findAll(query: FindJobRequestsQueryDto): Promise<JobRequest[]> {
    await this.cleanExpiredRequests();

    const filter: FilterQuery<JobRequest> = {};
    const specialty = query.specialty ?? query.category;
    if (specialty) filter.category = createAccentInsensitiveRegex(specialty);
    if (query.status) filter.status = query.status;
    if (query.urgency) filter.urgency = query.urgency;

    return this.jobRequestModel
      .find(filter)
      .sort({ createdAt: -1 })
      .populate('clientId', 'name')
      .populate('proposals.professionalId', 'name specialty')
      .exec();
  }

  async findByClient(clientId: string): Promise<JobRequest[]> {
    await this.cleanExpiredRequests();

    if (!Types.ObjectId.isValid(clientId)) {
      throw new BadRequestException('Invalid client ID');
    }

    return this.jobRequestModel
      .find({ clientId })
      .sort({ createdAt: -1 })
      .populate('proposals.professionalId', 'name specialty')
      .exec();
  }

  async cleanExpiredRequests(): Promise<void> {
    await this.jobRequestModel
      .deleteMany({
        status: JobRequestStatus.ABIERTA,
        createdAt: {
          $lt: new Date(Date.now() - 24 * 60 * 60 * 1000),
        },
      })
      .exec();
  }

  async remove(id: string): Promise<{ deleted: true; id: string }> {
    this.validateObjectId(id, 'job request');
    const deleted = await this.jobRequestModel.findByIdAndDelete(id).exec();
    if (!deleted) {
      throw new NotFoundException('Job request not found');
    }

    return { deleted: true, id };
  }

  async addProposal(id: string, dto: CreateProposalDto): Promise<JobRequest> {
    this.validateObjectId(id, 'job request');
    const requestId = new Types.ObjectId(id);
    const professional = await this.professionalModel
      .findById(dto.professionalId)
      .exec();
    if (!professional) {
      throw new NotFoundException('Professional not found');
    }

    const request = await this.jobRequestModel
      .findById(requestId)
      .select('category')
      .exec();
    if (!request) {
      throw new NotFoundException('Job request not found');
    }
    if (
      professional.specialty &&
      createAccentInsensitiveRegex(request.category).test(
        professional.specialty.trim(),
      ) === false
    ) {
      throw new BadRequestException(
        'Solo podés enviar presupuestos a solicitudes de tu misma especialidad',
      );
    }

    const updated = await this.jobRequestModel
      .findOneAndUpdate(
        {
          _id: requestId,
          status: JobRequestStatus.ABIERTA,
          'proposals.professionalId': { $ne: dto.professionalId },
        },
        {
          $push: {
            proposals: {
              ...dto,
              professionalId: new Types.ObjectId(dto.professionalId),
            },
          },
        },
        { new: true, runValidators: true },
      )
      .exec();

    if (updated) return updated;
    return this.throwProposalUpdateReason(requestId, dto.professionalId);
  }

  async acceptProposal(id: string, proposalId: string): Promise<JobRequest> {
    this.validateObjectId(id, 'job request');
    this.validateObjectId(proposalId, 'proposal');

    const request = await this.jobRequestModel.findById(id).exec();
    if (!request) {
      throw new NotFoundException('Job request not found');
    }
    if (request.status !== JobRequestStatus.ABIERTA) {
      throw new ConflictException('Job request is not open');
    }

    const proposal = request.proposals.find(
      (item) => item._id?.toString() === proposalId,
    );
    if (!proposal) {
      throw new NotFoundException('Proposal not found');
    }

    for (const item of request.proposals) {
      item.status =
        item._id?.toString() === proposalId
          ? ProposalStatus.ACEPTADA
          : ProposalStatus.RECHAZADA;
    }
    request.status = JobRequestStatus.ASIGNADA;
    request.acceptedProposal = new Types.ObjectId(proposalId);

    return request.save();
  }

  async updateStatus(
    id: string,
    status: UpdateJobRequestStatusDto['status'],
  ): Promise<JobRequest> {
    this.validateObjectId(id, 'job request');
    const request = await this.jobRequestModel
      .findByIdAndUpdate(id, { status }, { new: true, runValidators: true })
      .exec();

    if (!request) {
      throw new NotFoundException('Job request not found');
    }
    return request;
  }

  private validateObjectId(id: string, label: string): void {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`Invalid ${label} ID`);
    }
  }

  private async throwProposalUpdateReason(
    requestId: Types.ObjectId,
    professionalId: string,
  ): Promise<never> {
    const request = await this.jobRequestModel.findById(requestId).exec();
    if (!request) {
      throw new NotFoundException('Job request not found');
    }
    if (request.status !== JobRequestStatus.ABIERTA) {
      throw new ConflictException('Job request is not open');
    }
    if (
      request.proposals.some(
        (proposal) => proposal.professionalId.toString() === professionalId,
      )
    ) {
      throw new ConflictException(
        'Professional has already submitted a proposal',
      );
    }
    throw new ConflictException('Could not add proposal');
  }
}
