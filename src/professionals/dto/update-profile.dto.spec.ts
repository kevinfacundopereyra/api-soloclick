import { ValidationPipe } from '@nestjs/common';
import { UpdateProfileDto } from './update-profile.dto';

describe('UpdateProfileDto', () => {
  it('accepts a Base64 profile image and image gallery', async () => {
    const pipe = new ValidationPipe({ transform: true, whitelist: true });
    const payload = {
      profileImage: 'data:image/jpeg;base64,profile',
      avatar: 'data:image/jpeg;base64,avatar',
      images: ['data:image/jpeg;base64,work'],
    };

    await expect(
      pipe.transform(payload, {
        type: 'body',
        metatype: UpdateProfileDto,
      }),
    ).resolves.toMatchObject(payload);
  });
});
