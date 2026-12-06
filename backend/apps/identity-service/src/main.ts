import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { IdentityServiceModule } from './identity-service.module.js';
import { HttpExceptionFilter } from '@app/common/error/http-exception.filter.js';
import { CorrelationIdInterceptor } from '@app/common/correlation/correlation-id.interceptor.js';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';

async function bootstrap() {
  const app = await NestFactory.create(IdentityServiceModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new CorrelationIdInterceptor());
  app.useGlobalGuards(app.get(ThrottlerGuard));

  await app.listen(process.env.PORT ?? 3001);
}
await bootstrap();
