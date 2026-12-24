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

  it('POST /auth/send-otp — chặn request thứ 6 trong cùng 1 phút của cùng email, nhưng không khóa user khác qua Ngrok', async () => {
    const email = 'ratelimit-test@example.com';

    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/auth/send-otp')
        .set('X-Forwarded-For', '123.21.117.125')
        .send({ email })
        .expect(201);
    }

    await request(app.getHttpServer())
      .post('/auth/send-otp')
      .set('X-Forwarded-For', '123.21.117.125')
      .send({ email })
      .expect(429);

    // Người chơi khác cùng mạng hoặc khác IP vẫn nhận OTP bình thường
    await request(app.getHttpServer())
      .post('/auth/send-otp')
      .set('X-Forwarded-For', '123.21.117.125')
      .send({ email: 'another-player@example.com' })
      .expect(201);
  });
});
