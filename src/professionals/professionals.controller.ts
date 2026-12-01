import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Put,
  Delete,
  Patch,
  Query,
  UseGuards,
  Request,
  UseInterceptors,
  UploadedFiles,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ProfessionalsService } from './professionals.service';
import { CreateProfessionalDto } from './dto/create-professional.dto';
import {
  UpdateProfileDto,
  UpdateProfessionalDto,
} from './dto/update-profile.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import * as jwt from 'jsonwebtoken';

@Controller('professionals')
export class ProfessionalsController {
  constructor(private readonly professionalsService: ProfessionalsService) {}

  @Get()
  findAll() {
    return this.professionalsService.findAll();
  }

  @Get('by-specialty/:specialty')
  findBySpecialty(@Param('specialty') specialty: string) {
    return this.professionalsService.findBySpecialty(specialty);
  }

  @Get('by-modality/:modality')
  findByModality(@Param('modality') modality: 'local' | 'home') {
    return this.professionalsService.findByModality(modality);
  }

  @Get('filter/:specialty/:modality')
  findBySpecialtyAndModality(
    @Param('specialty') specialty: string,
    @Param('modality') modality: 'local' | 'home',
  ) {
    return this.professionalsService.findBySpecialtyAndModality(
      specialty,
      modality,
    );
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  async getProfile(@Request() req) {
    return this.professionalsService.getProfile(
      req.user.sub,
      req.user.email,
    );
  }

  @Put('profile')
  @UseGuards(JwtAuthGuard)
  async updateProfile(
    @Request() req,
    @Body() updateProfileDto: UpdateProfileDto,
  ) {
    return this.professionalsService.updateProfile(
      req.user.sub,
      updateProfileDto,
      req.user.email,
    );
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  async patchProfile(
    @Request() req,
    @Body() updateProfileDto: UpdateProfileDto,
  ) {
    return this.professionalsService.updateProfile(
      req.user.sub,
      updateProfileDto,
      req.user.email,
    );
  }

  @Patch(':id')
  updateById(
    @Param('id') id: string,
    @Body() updateProfessionalDto: UpdateProfessionalDto,
  ) {
    return this.professionalsService.updateProfile(id, updateProfessionalDto);
  }

  @Post('upload-images')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FilesInterceptor('images', 5))
  async uploadImages(@Request() req, @UploadedFiles() files) {
    return this.professionalsService.uploadProfileImages(req.user.sub, files);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() loginDto: { email: string; password: string }) {
    const professional = await this.professionalsService.findByEmail(
      loginDto.email,
    );

    if (!professional || professional.password !== loginDto.password) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const token = jwt.sign(
      {
        sub: professional._id,
        name: professional.name,
        userType: professional.userType,
        email: professional.email,
      },
      process.env.JWT_SECRET || 'default_secret',
      { expiresIn: '1d' },
    );

    return {
      success: true,
      user: professional,
      token,
    };
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.professionalsService.findById(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createProfessionalDto: CreateProfessionalDto) {
    const requiredFields = [
      'name',
      'email',
      'password',
      'phone',
      'city',
      'specialty',
      'locations',
    ];
    const missingFields = requiredFields.filter(
      (field) => !createProfessionalDto[field],
    );

    if (missingFields.length > 0) {
      throw new BadRequestException(
        `Faltan campos requeridos: ${missingFields.join(', ')}`,
      );
    }

    const existingProfessional = await this.professionalsService.findByEmail(
      createProfessionalDto.email,
    );
    if (existingProfessional) {
      throw new ConflictException('El email ya está registrado');
    }

    const result = await this.professionalsService.create(
      createProfessionalDto,
    );

    return {
      success: true,
      message: 'Profesional registrado exitosamente',
      professional: {
        id: result.professional._id,
        name: result.professional.name,
        email: result.professional.email,
        phone: result.professional.phone,
        city: result.professional.city,
        specialty: result.professional.specialty,
        userType: result.professional.userType,
        locations: result.professional.locations,
      },
      token: result.token,
    };
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() updateProfessionalDto: CreateProfessionalDto,
  ) {
    return this.professionalsService.update(id, updateProfessionalDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.professionalsService.remove(id);
  }
}
