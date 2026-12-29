import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { resolveEffectivePermissions } from '@maktab/shared';
import { PrismaService } from '../../common/prisma.service';
import { AuthUser } from '../../common/auth.guard';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(login: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { login: login.trim().toLowerCase() },
      include: {
        school: true,
        roles: { include: { role: { include: { permissions: true } } } },
        permissionOverrides: true,
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Login yoki parol noto\'g\'ri');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Login yoki parol noto\'g\'ri');
    }

    const roleSlugs = user.roles.map((ur) => ur.role.slug);
    const rolePerms = user.roles.flatMap((ur) =>
      ur.role.permissions.map((p) => p.permission),
    );
    const effective = resolveEffectivePermissions(
      rolePerms,
      user.permissionOverrides.map((o) => ({
        permission: o.permission,
        granted: o.granted,
      })),
    );

    const payload: AuthUser = {
      sub: user.id,
      login: user.login,
      schoolId: user.schoolId,
      roles: roleSlugs,
      permissions: Array.from(effective),
      isPlatformAdmin: user.schoolId === null,
    };

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await this.prisma.auditLog.create({
      data: {
        schoolId: user.schoolId,
        userId: user.id,
        action: 'LOGIN',
        entity: 'User',
        entityId: user.id,
      },
    });

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: process.env.JWT_SECRET || 'dev-secret-change-me',
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    });

    return {
      accessToken,
      mustChangePassword: user.mustChangePassword,
      user: {
        id: user.id,
        login: user.login,
        firstName: user.firstName,
        lastName: user.lastName,
        locale: user.locale,
        theme: user.theme,
        roles: roleSlugs,
        permissions: Array.from(effective),
        school: user.school
          ? {
              id: user.school.id,
              slug: user.school.slug,
              name: user.school.name,
              primaryColor: user.school.primaryColor,
              gradingSystem: user.school.gradingSystem,
            }
          : null,
      },
    };
  }

  async changePassword(userId: string, newPassword: string) {
    if (!newPassword || newPassword.length < 8) {
      throw new BadRequestException("Parol kamida 8 ta belgidan iborat bo'lishi kerak");
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: false },
    });
    return { success: true };
  }

  /**
   * Request SMS OTP for password reset (Eskiz.uz hook).
   * SMS is strictly used for password recovery, not daily logins.
   */
  async requestPasswordResetOtp(phone: string) {
    const normalized = phone.replace(/\s+/g, '');
    const user = await this.prisma.user.findFirst({ where: { phone: normalized } });
    if (!user) {
      return { sent: true }; // Prevent user enumeration
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = await bcrypt.hash(code, 8);
    await this.prisma.passwordResetOtp.create({
      data: {
        phone: normalized,
        codeHash,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      },
    });

    // In production, dispatch via Eskiz.uz API when ESKIZ_EMAIL/ESKIZ_PASSWORD are set
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[SMS OTP DEV] Phone: ${normalized}, Code: ${code}`);
    }
    return { sent: true };
  }

  async getProfile(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        login: true,
        firstName: true,
        lastName: true,
        middleName: true,
        phone: true,
        email: true,
        locale: true,
        theme: true,
        fontSize: true,
        nameFormat: true,
        telegramId: true,
        mustChangePassword: true,
        school: true,
        roles: { include: { role: true } },
      },
    });
  }
}
