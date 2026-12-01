import { ForbiddenException } from '@nestjs/common';
import { ProfessionalsController } from './professionals.controller';
import { ProfessionalsService } from './professionals.service';

describe('ProfessionalsService', () => {
  let service: ProfessionalsService;
  let model: any;
  let userModel: any;

  beforeEach(() => {
    model = {
      find: jest.fn(),
      findById: jest.fn(),
      findOne: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ modifiedCount: 0 }),
    };
    userModel = {
      findByIdAndUpdate: jest.fn(),
      findOneAndUpdate: jest.fn(),
    };

    service = new ProfessionalsService(model, userModel, {} as any);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should repair corrupted specialties and accented professional names on startup', async () => {
    await service.onModuleInit();

    expect(model.updateMany).toHaveBeenCalledWith(
      { specialty: { $regex: /^Plomer\?+a$/i } },
      { $set: { specialty: 'Plomería' } },
    );
    expect(model.updateMany).toHaveBeenCalledWith(
      { specialty: { $regex: /^Servicio T\?+cnico$/i } },
      { $set: { specialty: 'Servicio Técnico' } },
    );
    expect(model.updateMany).toHaveBeenCalledWith(
      { name: { $regex: /^Mat(?:í|i|\?+)as Ledesma$/i } },
      { $set: { name: 'Matías Ledesma' } },
    );
    expect(model.updateMany).toHaveBeenCalledTimes(7);
  });

  it('should sync the geolocation field from the saved locations when updating profile', async () => {
    const professional = {
      _id: '507f1f77bcf86cd799439011',
      description: 'desc',
      address: 'Calle 123',
      workingHours: { monday: { open: '09:00', close: '18:00' } },
    };

    model.findById = jest.fn().mockResolvedValue(professional);
    model.findByIdAndUpdate = jest.fn().mockResolvedValue({
      _id: '507f1f77bcf86cd799439011',
      locations: [{ latitude: -34.6037, longitude: -58.3816 }],
      location: { type: 'Point', coordinates: [-58.3816, -34.6037] },
    });

    const result = await service.updateProfile('507f1f77bcf86cd799439011', {
      locations: [
        { latitude: -34.6037, longitude: -58.3816, address: 'Av. 9 de Julio' },
      ],
    });

    expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439011',
      expect.objectContaining({
        $set: expect.objectContaining({
          locations: [
            {
              latitude: -34.6037,
              longitude: -58.3816,
              address: 'Av. 9 de Julio',
            },
          ],
          location: {
            type: 'Point',
            coordinates: [-58.3816, -34.6037],
          },
        }),
      }),
      { new: true },
    );

    expect(result.location).toEqual({
      type: 'Point',
      coordinates: [-58.3816, -34.6037],
    });
  });

  it('should update profile image and work gallery', async () => {
    model.findById = jest.fn().mockResolvedValue({
      _id: '507f1f77bcf86cd799439011',
    });
    model.findByIdAndUpdate = jest.fn().mockResolvedValue({
      _id: '507f1f77bcf86cd799439011',
      email: 'professional@example.com',
      profileImage: 'data:image/jpeg;base64,profile',
      images: ['data:image/jpeg;base64,work'],
    });
    userModel.findByIdAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ _id: '507f1f77bcf86cd799439011' }),
    });

    await service.updateProfile('507f1f77bcf86cd799439011', {
      profileImage: 'data:image/jpeg;base64,profile',
      images: ['data:image/jpeg;base64,work'],
    });

    expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439011',
      {
        $set: {
          profileImage: 'data:image/jpeg;base64,profile',
          images: ['data:image/jpeg;base64,work'],
          profileCompleted: false,
        },
      },
      { new: true },
    );
    expect(userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439011',
      {
        $set: {
          profileImage: 'data:image/jpeg;base64,profile',
          images: ['data:image/jpeg;base64,work'],
        },
      },
      { new: true, runValidators: true },
    );
    expect(userModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('should sync profile media by email when the user ID differs', async () => {
    model.findById = jest.fn().mockResolvedValue(null);
    const professional = {
      _id: '507f1f77bcf86cd799439013',
      email: 'professional@example.com',
      images: [],
    };
    model.findOne
      .mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue(null),
      })
      .mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue(professional),
      });
    model.findByIdAndUpdate = jest.fn().mockResolvedValue({
      _id: professional._id,
      email: 'professional@example.com',
      profileImage: 'data:image/jpeg;base64,profile',
      images: [],
    });
    userModel.findByIdAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    });
    userModel.findOneAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ _id: 'user-id' }),
    });

    await service.updateProfile(
      '507f1f77bcf86cd799439011',
      { profileImage: 'data:image/jpeg;base64,profile' },
      'professional@example.com',
    );

    expect(model.findOne).toHaveBeenNthCalledWith(1, {
      userId: '507f1f77bcf86cd799439011',
    });
    expect(model.findOne).toHaveBeenNthCalledWith(2, {
      email: 'professional@example.com',
    });
    expect(userModel.findOneAndUpdate).toHaveBeenCalledWith(
      { email: 'professional@example.com' },
      {
        $set: {
          profileImage: 'data:image/jpeg;base64,profile',
          images: [],
        },
      },
      { new: true, runValidators: true },
    );
  });

  it('should resolve profiles by userId and map avatar to profileImage', async () => {
    const userId = '507f1f77bcf86cd799439011';
    const professional = {
      _id: '507f1f77bcf86cd799439013',
      userId,
      email: 'professional@example.com',
      images: [],
    };
    model.findById = jest.fn().mockResolvedValue(null);
    model.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(professional),
    });
    model.findByIdAndUpdate = jest.fn().mockResolvedValue({
      ...professional,
      profileImage: 'data:image/jpeg;base64,avatar',
    });
    userModel.findByIdAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ _id: userId }),
    });

    await service.updateProfile(userId, {
      avatar: 'data:image/jpeg;base64,avatar',
    });

    expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
      professional._id,
      {
        $set: {
          profileImage: 'data:image/jpeg;base64,avatar',
          profileCompleted: false,
        },
      },
      { new: true },
    );
    expect(userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      userId,
      {
        $set: {
          profileImage: 'data:image/jpeg;base64,avatar',
          images: [],
        },
      },
      { new: true, runValidators: true },
    );
  });
});
