import { ValidationPipe } from '@nestjs/common';
import { UpdateUserDto } from './update-user.dto';

describe('UpdateUserDto', () => {
  it('accepts a Base64 profile image and image gallery', async () => {
    const pipe = new ValidationPipe({ transform: true, whitelist: true });
    const payload = {
      profileImage: 'data:image/jpeg;base64,profile',
      avatarUrl: 'data:image/jpeg;base64,avatar',
      images: ['data:image/jpeg;base64,work'],
    };

    await expect(
      pipe.transform(payload, {
        type: 'body',
        metatype: UpdateUserDto,
      }),
    ).resolves.toMatchObject(payload);
  });
});
