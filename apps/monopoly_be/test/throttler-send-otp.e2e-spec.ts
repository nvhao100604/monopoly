import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { AuthService } from './../src/auth/auth.service';

describe('send-otp rate limit (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AuthService)
      .useValue({
        sendOtp: jest.fn().mockResolvedValue({ message: 'OTP sent' }),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('POST /auth/send-otp — chặn request thứ 4 trong cùng 5 phút', async () => {
    const email = 'ratelimit-test@example.com';

    for (let i = 0; i < 3; i++) {
      await request(app.getHttpServer())
        .post('/auth/send-otp')
        .send({ email })
        .expect(201);
    }

    await request(app.getHttpServer())
      .post('/auth/send-otp')
      .send({ email })
      .expect(429);
  });
});
