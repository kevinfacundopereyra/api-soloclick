import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';

function isAddressInUseError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'EADDRINUSE'
  );
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.use(json({ limit: '10mb' }));
  app.use(urlencoded({ extended: true, limit: '10mb' }));
  app.enableCors();
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      transformOptions: { enableImplicitConversion: true },
      whitelist: true,
      forbidNonWhitelisted: false,
    }),
  );

  const preferredPort = Number(process.env.PORT) || 3000;
  let port = preferredPort;

  while (true) {
    try {
      await app.listen(port);
      console.log(`Server running on http://localhost:${port}`);
      return;
    } catch (error) {
      if (!isAddressInUseError(error)) {
        throw error;
      }

      port += 1;
      console.warn(`Puerto ${port - 1} ocupado. Intentando ${port}...`);
    }
  }
}

void bootstrap();
