import { RequestMethod } from '@nestjs/common';
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

describe('UsersController', () => {
  let controller: UsersController;
  let usersService: { updateProfile: jest.Mock };

  beforeEach(async () => {
    usersService = { updateProfile: jest.fn().mockResolvedValue({}) };
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        {
          provide: UsersService,
          useValue: {
            findAll: jest.fn(),
            create: jest.fn(),
            findByEmail: jest.fn(),
            findById: jest.fn(),
            updateProfile: usersService.updateProfile,
          },
        },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('updates the authenticated user through PATCH /users/profile', () => {
    const request = { user: { sub: 'user-id' } };
    const updateUserDto: UpdateUserDto = {
      profileImage: 'data:image/jpeg;base64,profile',
    };

    controller.patchProfile(request, updateUserDto);

    expect(usersService.updateProfile).toHaveBeenCalledWith(
      'user-id',
      updateUserDto,
    );
  });

  it('registers guarded profile update routes for PATCH and PUT', () => {
    expect(
      Reflect.getMetadata(
        PATH_METADATA,
        UsersController.prototype.patchProfile,
      ),
    ).toBe('profile');
    expect(
      Reflect.getMetadata(
        METHOD_METADATA,
        UsersController.prototype.patchProfile,
      ),
    ).toBe(RequestMethod.PATCH);
    expect(
      Reflect.getMetadata(
        PATH_METADATA,
        UsersController.prototype.updateProfile,
      ),
    ).toBe('profile');
    expect(
      Reflect.getMetadata(
        METHOD_METADATA,
        UsersController.prototype.updateProfile,
      ),
    ).toBe(RequestMethod.PUT);
    expect(
      Reflect.getMetadata(
        GUARDS_METADATA,
        UsersController.prototype.patchProfile,
      ),
    ).toContain(JwtAuthGuard);
    expect(
      Reflect.getMetadata(
        GUARDS_METADATA,
        UsersController.prototype.updateProfile,
      ),
    ).toContain(JwtAuthGuard);
  });
});
