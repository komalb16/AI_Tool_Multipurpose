import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from './app/app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['log', 'warn', 'error', 'debug'],
  });

  // Allow requests from the Next.js dev server (and production URL)
  app.enableCors({
    origin: [
      'http://localhost:3000',   // Next.js dev
      'http://localhost:3001',
      process.env.FRONTEND_URL ?? 'http://localhost:3000',
    ],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  const port = process.env.PORT ?? 4000;
  await app.listen(port);

  const logger = new Logger('Bootstrap');
  logger.log(`Workflow engine running on http://localhost:${port}`);
  logger.log(`Try: curl -X POST http://localhost:${port}/run-workflow -H "Content-Type: application/json" -d @test-payload.json`);
}

bootstrap();
