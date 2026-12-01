import { ForbiddenException } from '@nestjs/common';
import { ProfessionalsController } from './professionals.controller';
import { ProfessionalsService } from './professionals.service';

describe('ProfessionalsService', () => {
  let service: ProfessionalsService;
  let model: any;

  beforeEach(() => {
    model = {
      find: jest.fn(),
      findById: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ modifiedCount: 0 }),
    };

    service = new ProfessionalsService(model, {} as any);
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
      _id: 'abc123',
      description: 'desc',
      address: 'Calle 123',
      workingHours: { monday: { open: '09:00', close: '18:00' } },
    };

    model.findById = jest.fn().mockResolvedValue(professional);
    model.findByIdAndUpdate = jest.fn().mockResolvedValue({
      _id: 'abc123',
      locations: [{ latitude: -34.6037, longitude: -58.3816 }],
      location: { type: 'Point', coordinates: [-58.3816, -34.6037] },
    });

    const result = await service.updateProfile('abc123', {
      locations: [
        { latitude: -34.6037, longitude: -58.3816, address: 'Av. 9 de Julio' },
      ],
    });

    expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
      'abc123',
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
    model.findById = jest.fn().mockResolvedValue({});
    model.findByIdAndUpdate = jest.fn().mockResolvedValue({
      profileImage: 'data:image/jpeg;base64,profile',
      images: ['data:image/jpeg;base64,work'],
    });

    await service.updateProfile('abc123', {
      profileImage: 'data:image/jpeg;base64,profile',
      images: ['data:image/jpeg;base64,work'],
    });

    expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
      'abc123',
      {
        $set: {
          profileImage: 'data:image/jpeg;base64,profile',
          images: ['data:image/jpeg;base64,work'],
          profileCompleted: false,
        },
      },
      { new: true },
    );
  });
});
