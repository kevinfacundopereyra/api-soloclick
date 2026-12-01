import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { UsersService } from './users.service';
import { User } from './schemas/user.schema';

describe('UsersService', () => {
  let service: UsersService;
  let userModel: { findByIdAndUpdate: jest.Mock };

  beforeEach(async () => {
    userModel = { findByIdAndUpdate: jest.fn() };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getModelToken(User.name),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
            findById: jest.fn(),
            ...userModel,
          },
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('updates profile image and gallery fields', async () => {
    const updatedUser = {
      profileImage: 'data:image/jpeg;base64,profile',
      images: ['data:image/jpeg;base64,work'],
    };
    userModel.findByIdAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue(updatedUser),
    });

    await expect(
      service.updateProfile('user-id', {
        profileImage: updatedUser.profileImage,
        images: updatedUser.images,
      }),
    ).resolves.toEqual(updatedUser);

    expect(userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      'user-id',
      { $set: updatedUser },
      { new: true, runValidators: true },
    );
  });
});
