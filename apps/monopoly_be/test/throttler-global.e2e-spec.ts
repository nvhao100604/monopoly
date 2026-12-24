import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('Global rate limit (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET / — chặn request thứ 61 trong cùng 1 phút của cùng 1 IP', async () => {
    for (let i = 0; i < 60; i++) {
      await request(app.getHttpServer()).get('/').expect(200);
    }

    await request(app.getHttpServer()).get('/').expect(429);
  });
});
