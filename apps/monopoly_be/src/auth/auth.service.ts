import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';

@Injectable()
export class AuthService {
  // In-memory OTP store: email -> { otp, expiresAt }
  private otpStore = new Map<string, { otp: string; expiresAt: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
  ) {}

  /**
   * Dọn định kỳ các OTP đã hết hạn khỏi bộ nhớ, kể cả khi user chưa bao giờ
   * gọi lại verify-otp (tránh Map phình vô hạn theo số email từng request).
   */
  @Interval(60_000)
  sweepExpiredOtps(): void {
    const now = Date.now();
    for (const [email, entry] of this.otpStore.entries()) {
      if (entry.expiresAt < now) {
        this.otpStore.delete(email);
      }
    }
  }

  /**
   * Gửi OTP 6 số về email.
   * Nếu là email mới => sẽ tạo tài khoản sau khi verify.
   */
  async sendOtp(email: string): Promise<{ message: string }> {
    const normalizedEmail = email.trim().toLowerCase();

    // Sinh OTP 6 số
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 phút

    this.otpStore.set(normalizedEmail, { otp, expiresAt });

    // Gửi email qua Gmail SMTP (Nodemailer)
    const emailSent = await this.mailService.sendOtpEmail(normalizedEmail, otp);

    // Fallback: log OTP ra console khi chạy dev hoặc khi gửi mail thất bại
    if (!emailSent || process.env.NODE_ENV !== 'production') {
      console.log(`[DEV] OTP for ${normalizedEmail}: ${otp}`);
    }

    return { message: `Mã OTP đã được gửi đến ${normalizedEmail}` };
  }

  /**
   * Verify OTP, tạo/tìm User, trả về JWT.
   */
  async verifyOtp(
    email: string,
    otp: string,
  ): Promise<{
    access_token: string;
    userId: string;
    username: string;
    email: string;
  }> {
    const normalizedEmail = email.trim().toLowerCase();
    const stored = this.otpStore.get(normalizedEmail);

    if (!stored) {
      throw new UnauthorizedException(
        'OTP không tồn tại. Vui lòng yêu cầu lại.',
      );
    }

    if (Date.now() > stored.expiresAt) {
      this.otpStore.delete(normalizedEmail);
      throw new UnauthorizedException(
        'OTP đã hết hạn. Vui lòng yêu cầu mã mới.',
      );
    }

    if (stored.otp !== otp.trim()) {
      throw new UnauthorizedException('OTP không đúng.');
    }

    // Xóa OTP sau khi dùng
    this.otpStore.delete(normalizedEmail);

    // Tìm hoặc tạo User
    let user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      // Tạo username từ phần trước @ của email
      const baseUsername = normalizedEmail
        .split('@')[0]
        .replace(/[^a-zA-Z0-9_]/g, '');
      let username = baseUsername;
      let suffix = 1;

      // Đảm bảo username là unique
      while (await this.prisma.user.findUnique({ where: { username } })) {
        username = `${baseUsername}${suffix++}`;
      }

      user = await this.prisma.user.create({
        data: { email: normalizedEmail, username },
      });
    }

    // Ký JWT
    const payload = {
      sub: user.id,
      email: user.email,
      username: user.username,
    };
    const access_token = this.jwtService.sign(payload);

    return {
      access_token,
      userId: user.id,
      username: user.username,
      email: user.email,
    };
  }

  /**
   * Lấy lịch sử trận đấu của user (tối đa 10 trận gần nhất).
   */
  async getHistory(userId: string) {
    // Tìm tất cả Player records của user này
    const players = await this.prisma.player.findMany({
      where: { userId },
      select: { gameSessionId: true },
    });

    const sessionIds = players.map((p) => p.gameSessionId);

    const histories = await this.prisma.matchHistory.findMany({
      where: { gameSessionId: { in: sessionIds } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    // Parse ranking JSON và gắn thêm thông tin user
    return histories.map((h) => {
      let ranking: Array<{ userId: string; rank: number }> = [];
      try {
        ranking = JSON.parse(h.ranking) as Array<{
          userId: string;
          rank: number;
        }>;
      } catch {
        // ranking giữ nguyên mảng rỗng
      }

      const myEntry = ranking.find((r) => r.userId === userId);
      return {
        id: h.id,
        gameSessionId: h.gameSessionId,
        winnerId: h.winnerId,
        winnerName: h.winnerName,
        myRank: myEntry?.rank ?? null,
        totalPlayers: ranking.length,
        createdAt: h.createdAt,
        ranking,
      };
    });
  }

  /**
   * Lấy thông tin mới nhất của user từ DB (tránh trả về username cũ từ JWT).
   */
  async getMe(
    userId: string,
  ): Promise<{ userId: string; email: string; username: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, username: true },
    });
    if (!user) {
      throw new UnauthorizedException('Tài khoản không tồn tại');
    }
    return {
      userId: user.id,
      email: user.email,
      username: user.username,
    };
  }

  /**
   * Đổi username hiển thị và cấp lại JWT mới chứa username đã cập nhật.
   */
  async updateUsername(
    userId: string,
    newUsername: string,
  ): Promise<{ username: string; access_token: string }> {
    const trimmed = newUsername.trim();
    if (!trimmed || trimmed.length < 2 || trimmed.length > 20) {
      throw new BadRequestException('Username phải từ 2-20 ký tự');
    }

    const existing = await this.prisma.user.findUnique({
      where: { username: trimmed },
    });
    if (existing && existing.id !== userId) {
      throw new BadRequestException('Username này đã được sử dụng');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { username: trimmed },
    });

    const access_token = this.jwtService.sign({
      sub: updated.id,
      email: updated.email,
      username: updated.username,
    });

    return { username: updated.username, access_token };
  }
}
