import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';

describe('AuthService.sweepExpiredOtps', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: {} },
        { provide: JwtService, useValue: { sign: jest.fn() } },
        {
          provide: MailService,
          useValue: { sendOtpEmail: jest.fn().mockResolvedValue(true) },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('xoá OTP đã hết hạn nhưng giữ nguyên OTP còn hạn', async () => {
    const nowSpy = jest.spyOn(Date, 'now');

    nowSpy.mockReturnValue(1_000_000);
    await service.sendOtp('expired@example.com');

    nowSpy.mockReturnValue(1_000_000 + 4 * 60 * 1000);
    await service.sendOtp('still-valid@example.com');

    // Mốc thời gian quét: qua hạn 5 phút của email đầu (gửi lúc 0, hết hạn ở +5min),
    // nhưng chưa qua hạn của email thứ 2 (gửi lúc +4min, hết hạn ở +9min).
    nowSpy.mockReturnValue(1_000_000 + 6 * 60 * 1000);
    service.sweepExpiredOtps();

    await expect(
      service.verifyOtp('expired@example.com', '000000'),
    ).rejects.toThrow('OTP không tồn tại. Vui lòng yêu cầu lại.');

    // Email thứ 2 vẫn còn entry trong store — sai OTP báo lỗi khác với "không tồn tại".
    await expect(
      service.verifyOtp('still-valid@example.com', 'wrong-otp'),
    ).rejects.toThrow('OTP không đúng.');

    nowSpy.mockRestore();
  });
});
