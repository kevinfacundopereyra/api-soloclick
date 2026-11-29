import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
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
    } catch (error: any) {
      if (error?.code !== 'EADDRINUSE') {
        throw error;
      }

      port += 1;
      console.warn(`Puerto ${port - 1} ocupado. Intentando ${port}...`);
    }
  }
}

bootstrap();
