import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { setDefaultResultOrder } from 'dns';
import { corsOptions } from './config/cors.config';
setDefaultResultOrder('ipv4first');

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.set('trust proxy', 1);
  app.enableCors(corsOptions);
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
