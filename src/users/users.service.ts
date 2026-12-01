/* import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User } from '../users/schemas/user.schema';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel('User')
    private readonly userModel: Model<User>,
  ) {}

  async findAll(): Promise<User[]> {
    return this.userModel.find().exec();
  }

  async create(createUserDto: any): Promise<User> {
    // Asignar userType por defecto si no se proporciona
    if (!createUserDto.userType) {
      createUserDto.userType = 'cliente'; // o el valor que corresponda
    }
    const createdUser = new this.userModel(createUserDto);
    return createdUser.save();
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userModel.findOne({ email }).exec();
  }
}
 */

import { Injectable, ConflictException, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User } from './schemas/user.schema';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import * as jwt from 'jsonwebtoken';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async findAll(): Promise<User[]> {
    try {
      return await this.userModel.find().exec();
    } catch (error) {
      throw new BadRequestException('Error retrieving users');
    }
  }

  async create(createUserDto: CreateUserDto): Promise<{ success: boolean; user: User; token: string }> {
    try {
      // Verificar si el email ya existe
      const existingUser = await this.findByEmail(createUserDto.email);
      if (existingUser) {
        throw new ConflictException('Email already exists');
      }

      // Asignar automáticamente userType como 'cliente'
      const userData = {
        ...createUserDto,
        userType: 'cliente'
      };

      const createdUser = new this.userModel(userData);
      const savedUser = await createdUser.save();

      // Generar token JWT después del registro exitoso
      const token = jwt.sign(
        {
          sub: savedUser._id,
          name: savedUser.name,
          userType: savedUser.userType,
          email: savedUser.email,
        },
        process.env.JWT_SECRET || 'default_secret',
        { expiresIn: '1d' },
      );

      return { success: true, user: savedUser, token };
    } catch (error: any) {
      if (error instanceof ConflictException) {
        throw error;
      }
      throw new BadRequestException('Error creating user: ' + error.message);
    }
  }

  async findById(id: string): Promise<User> {
    const user = await this.userModel.findById(id).exec();
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }
    return user;
  }

  async update(id: string, updateUserDto: UpdateUserDto): Promise<User> {
    const profileImage = updateUserDto.profileImage ?? updateUserDto.avatarUrl;
    const updateData = {
      ...updateUserDto,
      ...(profileImage !== undefined
        ? { profileImage, avatarUrl: profileImage }
        : {}),
    };
    const updatedUser = await this.userModel
      .findByIdAndUpdate(
        id,
        { $set: updateData },
        { new: true, runValidators: true },
      )
      .select('-password')
      .exec();

    if (!updatedUser) {
      throw new NotFoundException(`Usuario con ID ${id} no encontrado`);
    }

    return updatedUser;
  }

  async updateProfile(id: string, updateUserDto: UpdateUserDto): Promise<User> {
    return this.update(id, updateUserDto);
  }

  async findByEmail(email: string): Promise<User | null> {
    try {
      return await this.userModel.findOne({ email }).exec();
    } catch (error) {
      throw new BadRequestException('Error finding user by email');
    }
  }

  async updateUserPaymentMethods(userId: string, paymentMethods: any[]): Promise<User> {
    try {
      const updatedUser = await this.userModel.findByIdAndUpdate(
        userId,
        { $set: { paymentMethods } },
        { new: true, runValidators: true }
      ).exec();

      if (!updatedUser) {
        throw new NotFoundException(`Usuario con ID ${userId} no encontrado`);
      }

      return updatedUser;
    } catch (error: any) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException('Error actualizando los métodos de pago: ' + error.message);
    }
  }
}
