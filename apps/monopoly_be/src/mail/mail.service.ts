import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';
import { resolve4 } from 'dns/promises';

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter;
  private readonly SMTP_HOSTNAME = 'smtp.gmail.com';

  async onModuleInit() {
    await this.initTransporter();
  }

  private async initTransporter() {
    let host: string = this.SMTP_HOSTNAME;

    try {
      const addresses = await resolve4(this.SMTP_HOSTNAME);
      if (addresses?.length) {
        host = addresses[0]; // '142.250.4.108' — ép dùng IPv4 literal
        this.logger.log(`Resolved ${this.SMTP_HOSTNAME} -> IPv4: ${host}`);
      }
    } catch (e) {
      this.logger.warn(
        `Không resolve được IPv4 cho ${this.SMTP_HOSTNAME}, fallback dùng hostname. Lỗi: ${String(e)}`,
      );
    }

    this.transporter = nodemailer.createTransport({
      host,
      port: 465,
      secure: true,
      tls: {
        // BẮT BUỘC: vì host giờ là IP, TLS cần biết servername thật
        // để verify certificate CN/SAN của smtp.gmail.com
        servername: this.SMTP_HOSTNAME,
      },
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    } as SMTPTransport.Options);
  }

  async sendOtpEmail(to: string, otp: string): Promise<boolean> {
    const from = `"Monopoly Game 🎲" <${process.env.GMAIL_USER}>`;

    try {
      await this.transporter.verify();

      const info: unknown = await this.transporter.sendMail({
        from,
        to,
        subject: '🎲 Mã đăng nhập Monopoly của bạn',
        html: this.buildOtpHtml(otp),
      });

      const messageId =
        typeof info === 'object' && info !== null && 'messageId' in info
          ? String((info as { messageId?: string }).messageId ?? '')
          : '';
      this.logger.log(`OTP email sent to ${to} — MessageId: ${messageId}`);
      return true;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[MailService] Failed to send OTP email to ${to}: ${message}`,
      );
      console.error('[MailService] Raw Error:', error);
      return false;
    }
  }

  private buildOtpHtml(otp: string): string {
    return `
      <div style="font-family: Arial, sans-serif; padding: 20px;">
        <h2>Mã đăng nhập Monopoly</h2>
        <p>Mã OTP của bạn là: <strong style="font-size: 24px; color: #4F46E5;">${otp}</strong></p>
        <p>Mã này có hiệu lực trong 5 phút. Vui lòng không chia sẻ mã này với ai.</p>
      </div>
    `;
  }
}
