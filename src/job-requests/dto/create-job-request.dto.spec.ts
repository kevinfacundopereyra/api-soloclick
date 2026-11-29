import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateJobRequestDto } from './create-job-request.dto';

describe('CreateJobRequestDto', () => {
  const validRequest = {
    clientId: '507f1f77bcf86cd799439011',
    title: 'Reparación',
    description: 'Reparar una canilla',
    category: 'Plomería',
    location: 'Buenos Aires',
  };

  it('normalizes urgency and does not require clientName', async () => {
    const dto = plainToInstance(CreateJobRequestDto, {
      ...validRequest,
      urgency: 'Baja',
    });

    expect(dto.urgency).toBe('BAJA');
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects urgency values outside the supported options', async () => {
    const dto = plainToInstance(CreateJobRequestDto, {
      ...validRequest,
      urgency: 'INMEDIATA',
    });

    expect((await validate(dto)).map((error) => error.property)).toContain(
      'urgency',
    );
  });

  it('accepts optional latitude and longitude', async () => {
    const dto = plainToInstance(CreateJobRequestDto, {
      ...validRequest,
      lat: -34.6037,
      lng: -58.3816,
    });

    expect(await validate(dto)).toHaveLength(0);
  });

  it('accepts nested coordinates and validates their values', async () => {
    const validDto = plainToInstance(CreateJobRequestDto, {
      ...validRequest,
      coordinates: { lat: -34.6037, lng: -58.3816 },
    });
    const invalidDto = plainToInstance(CreateJobRequestDto, {
      ...validRequest,
      coordinates: { lat: 'south', lng: -58.3816 },
    });

    expect(await validate(validDto)).toHaveLength(0);
    expect(
      (await validate(invalidDto)).map((error) => error.property),
    ).toContain('coordinates');
  });

  it('accepts an optional client phone number as a string', async () => {
    const dto = plainToInstance(CreateJobRequestDto, {
      ...validRequest,
      clientPhone: '+54 11 5555-0101',
    });
    const invalidDto = plainToInstance(CreateJobRequestDto, {
      ...validRequest,
      clientPhone: 12345,
    });

    expect(await validate(dto)).toHaveLength(0);
    expect(
      (await validate(invalidDto)).map((error) => error.property),
    ).toContain('clientPhone');
  });
});
