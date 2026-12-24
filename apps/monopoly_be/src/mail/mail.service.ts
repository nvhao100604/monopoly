import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';
import { resolve4 } from 'dns/promises';

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;
  private readonly SMTP_HOSTNAME = 'smtp.gmail.com';
  private readonly BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

  async onModuleInit() {
    if (process.env.BREVO_API_KEY) {
      this.logger.log(
        'MailService initialized using Brevo HTTP API (port 443).',
      );
      return;
    }
    await this.initTransporter();
  }

  private async initTransporter() {
    let host: string = this.SMTP_HOSTNAME;

    try {
      const addresses = await resolve4(this.SMTP_HOSTNAME);
      if (addresses?.length) {
        host = addresses[0];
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

  private async sendViaBrevo(
    to: string,
    subject: string,
    html: string,
  ): Promise<boolean> {
    const apiKey = process.env.BREVO_API_KEY?.trim();
    const senderEmail = (
      process.env.MAIL_FROM_EMAIL ||
      process.env.GMAIL_USER ||
      ''
    ).trim();
    const senderName = (process.env.MAIL_FROM_NAME || 'Monopoly Sender').trim();

    if (!apiKey || !senderEmail) {
      this.logger.error(
        '[MailService] Thiếu BREVO_API_KEY hoặc MAIL_FROM_EMAIL.',
      );
      return false;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);

    try {
      const res = await fetch(this.BREVO_API_URL, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          'api-key': apiKey,
        },
        body: JSON.stringify({
          sender: {
            name: senderName,
            email: senderEmail,
          },
          to: [{ email: to }],
          subject,
          htmlContent: html,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const body = await res.text();
        this.logger.error(
          `[MailService] Brevo HTTP ${res.status} sending OTP to ${to}: ${body}`,
        );
        return false;
      }

      const data = (await res.json()) as { messageId?: string };
      this.logger.log(
        `OTP email sent via Brevo to ${to} — MessageId: ${data?.messageId ?? ''}`,
      );
      return true;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[MailService] Failed to send OTP via Brevo to ${to}: ${message}`,
      );
      return false;
    } finally {
      clearTimeout(timeout);
    }
  }

  async sendOtpEmail(to: string, otp: string): Promise<boolean> {
    const subject = '🎲 Mã đăng nhập Monopoly của bạn';
    const html = this.buildOtpHtml(otp);

    if (process.env.BREVO_API_KEY) {
      return this.sendViaBrevo(to, subject, html);
    }

    if (!this.transporter) {
      await this.initTransporter();
    }

    const from = `"${process.env.MAIL_FROM_NAME || 'Monopoly Game 🎲'}" <${process.env.GMAIL_USER}>`;

    try {
      const info: unknown = await this.transporter!.sendMail({
        from,
        to,
        subject,
        html,
      });

      const messageId =
        typeof info === 'object' && info !== null && 'messageId' in info
          ? String((info as { messageId?: string }).messageId ?? '')
          : '';
      this.logger.log(
        `OTP email sent via SMTP to ${to} — MessageId: ${messageId}`,
      );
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
