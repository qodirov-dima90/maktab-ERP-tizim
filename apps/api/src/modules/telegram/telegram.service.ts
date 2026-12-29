import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as crypto from 'crypto';
import { PrismaService } from '../../common/prisma.service';

@Injectable()
export class TelegramService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  /**
   * Verify Telegram WebApp initData using official HMAC-SHA256 signature.
   * Allows parents & students to open the Telegram Mini App without typing passwords.
   */
  verifyInitData(initData: string): { telegramId: string; username?: string } {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    const userRaw = params.get('user');

    if (!hash || !userRaw) {
      throw new UnauthorizedException('Invalid Telegram initData');
    }

    if (botToken) {
      params.delete('hash');
      const dataCheckString = Array.from(params.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${v}`)
        .join('\n');

      const secretKey = crypto
        .createHmac('sha256', 'WebAppData')
        .update(botToken)
        .digest();
      const computedHash = crypto
        .createHmac('sha256', secretKey)
        .update(dataCheckString)
        .digest('hex');

      if (computedHash !== hash) {
        throw new UnauthorizedException('Telegram initData signature mismatch');
      }
    }

    const parsed = JSON.parse(userRaw) as { id: number; username?: string };
    return { telegramId: String(parsed.id), username: parsed.username };
  }

  async authenticateMiniApp(initData: string) {
    const { telegramId } = this.verifyInitData(initData);
    const user = await this.prisma.user.findUnique({
      where: { telegramId },
      include: {
        school: true,
        roles: { include: { role: true } },
        parentLinks: {
          include: {
            student: {
              include: {
                user: { select: { firstName: true, lastName: true } },
                schoolClass: { select: { name: true, gradeLevel: true } },
              },
            },
          },
        },
      },
    });

    if (!user) {
      return { linked: false, telegramId };
    }

    const accessToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        login: user.login,
        schoolId: user.schoolId,
        roles: user.roles.map((r) => r.role.slug),
        permissions: [],
        isPlatformAdmin: user.schoolId === null,
      },
      {
        secret: process.env.JWT_SECRET || 'dev-secret-change-me',
        expiresIn: '24h',
      },
    );

    return {
      linked: true,
      accessToken,
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        roles: user.roles.map((r) => r.role.slug),
        children: user.parentLinks.map((pl) => ({
          id: pl.student.id,
          name: `${pl.student.user.firstName} ${pl.student.user.lastName}`,
          className: pl.student.schoolClass?.name ?? '',
          gradeLevel: pl.student.schoolClass?.gradeLevel ?? 0,
          stars: pl.student.totalStars,
          points: pl.student.lifetimePoints,
        })),
      },
    };
  }

  /** Send real-time Telegram notification to parent (Attendance, Grade, Note, Homework) */
  async sendNotification(telegramId: string, text: string) {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      console.log(`[TELEGRAM BOT MOCK] -> ${telegramId}: ${text}`);
      return { sent: true, mock: true };
    }

    const res = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: telegramId,
          text,
          parse_mode: 'HTML',
        }),
      },
    );
    return { sent: res.ok };
  }
}
