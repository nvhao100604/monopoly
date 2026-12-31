import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Request,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AuthenticatedRequest } from './types/request.types';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * POST /auth/send-otp
   * Body: { email: string }
   * Gửi OTP về email người dùng
   */
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('send-otp')
  async sendOtp(@Body() body: { email: string }) {
    if (!body.email || !body.email.includes('@')) {
      throw new BadRequestException('Email không hợp lệ');
    }
    return this.authService.sendOtp(body.email);
  }

  /**
   * POST /auth/verify-otp
   * Body: { email: string; otp: string }
   * Trả về { access_token, userId, username, email }
   */
  @Post('verify-otp')
  async verifyOtp(@Body() body: { email: string; otp: string }) {
    if (!body.email || !body.otp) {
      throw new BadRequestException('Email và OTP là bắt buộc');
    }
    return this.authService.verifyOtp(body.email, body.otp);
  }

  /**
   * GET /auth/me/history
   * Cần JWT. Trả về lịch sử trận đấu.
   */
  @UseGuards(JwtAuthGuard)
  @Get('me/history')
  async getHistory(@Request() req: AuthenticatedRequest) {
    return this.authService.getHistory(req.user.userId);
  }

  /**
   * GET /auth/me
   * Cần JWT. Trả về thông tin user mới nhất từ DB.
   */
  @UseGuards(JwtAuthGuard)
  @Get('me')
  async getMe(@Request() req: AuthenticatedRequest) {
    return this.authService.getMe(req.user.userId);
  }

  /**
   * PATCH /auth/me/username
   * Cần JWT. Đổi username hiển thị.
   */
  @UseGuards(JwtAuthGuard)
  @Patch('me/username')
  async updateUsername(
    @Request() req: AuthenticatedRequest,
    @Body() body: { username: string },
  ) {
    if (!body.username) throw new BadRequestException('Username là bắt buộc');
    return this.authService.updateUsername(req.user.userId, body.username);
  }
}
