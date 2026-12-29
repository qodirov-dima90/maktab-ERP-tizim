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
    if (!login || !password) {
      throw new BadRequestException('Login va parol kiritilishi shart');
    }

    const user = await this.prisma.user.findUnique({
      where: { login: login.trim().toLowerCase() },
      include: {
        school: true,
        roles: { include: { role: { include: { permissions: true } } } },
        permissionOverrides: true,
        studentProfile: {
          include: {
            schoolClass: { select: { id: true, name: true, gradeLevel: true } },
          },
        },
        parentLinks: {
          include: {
            student: {
              include: {
                user: { select: { id: true, firstName: true, lastName: true } },
                schoolClass: { select: { id: true, name: true, gradeLevel: true } },
              },
            },
          },
        },
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException("Login yoki parol noto'g'ri");
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException("Login yoki parol noto'g'ri");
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
        fontSize: user.fontSize,
        nameFormat: user.nameFormat,
        roles: roleSlugs,
        permissions: Array.from(effective),
        school: user.school
          ? {
              id: user.school.id,
              slug: user.school.slug,
              name: user.school.name,
              primaryColor: user.school.primaryColor,
              gradingSystem: user.school.gradingSystem,
              kidsModeMaxGrade: user.school.kidsModeMaxGrade,
              journalLockMidnight: user.school.journalLockMidnight,
            }
          : null,
        studentProfile: user.studentProfile
          ? {
              id: user.studentProfile.id,
              studentCode: user.studentProfile.studentCode,
              classId: user.studentProfile.classId,
              className: user.studentProfile.schoolClass?.name ?? '',
              gradeLevel: user.studentProfile.schoolClass?.gradeLevel ?? 0,
              totalStars: user.studentProfile.totalStars,
              spendablePoints: user.studentProfile.spendablePoints,
              lifetimePoints: user.studentProfile.lifetimePoints,
            }
          : null,
        children: user.parentLinks.map((pl) => ({
          id: pl.student.id,
          studentCode: pl.student.studentCode,
          firstName: pl.student.user.firstName,
          lastName: pl.student.user.lastName,
          classId: pl.student.classId,
          className: pl.student.schoolClass?.name ?? '',
          gradeLevel: pl.student.schoolClass?.gradeLevel ?? 0,
          totalStars: pl.student.totalStars,
          spendablePoints: pl.student.spendablePoints,
          lifetimePoints: pl.student.lifetimePoints,
          relationship: pl.relationship,
        })),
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
   * Formatted per WebOTP origin-bound SMS specification (@domain #code on last line).
   */
  async requestPasswordResetOtp(phone: string) {
    const normalized = (phone || '').replace(/[\s()-]+/g, '');
    if (normalized.length < 9) {
      throw new BadRequestException("Telefon raqami noto'g'ri");
    }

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

    const domain = process.env.APP_DOMAIN || 'maktabos.uz';
    const smsText = `MaktabOS parolni tiklash kodi: ${code}.\n\n@${domain} #${code}`;

    // In production, dispatch via Eskiz.uz API when ESKIZ_EMAIL/ESKIZ_PASSWORD are set
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[SMS OTP DEV] Phone: ${normalized}\n${smsText}`);
    }
    return { sent: true };
  }

  async verifyPasswordResetOtp(phone: string, code: string, newPassword: string) {
    const normalized = (phone || '').replace(/[\s()-]+/g, '');
    if (!code || !/^\d{6}$/.test(code.trim())) {
      throw new BadRequestException("Tasdiqlash kodi 6 ta raqamdan iborat bo'lishi kerak");
    }
    if (!newPassword || newPassword.length < 8) {
      throw new BadRequestException("Yangi parol kamida 8 ta belgidan iborat bo'lishi kerak");
    }

    const otp = await this.prisma.passwordResetOtp.findFirst({
      where: {
        phone: normalized,
        used: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otp) {
      throw new BadRequestException('Kod eskirgan yoki topilmadi');
    }

    const matches = await bcrypt.compare(code.trim(), otp.codeHash);
    if (!matches) {
      throw new BadRequestException("Tasdiqlash kodi noto'g'ri");
    }

    const user = await this.prisma.user.findFirst({ where: { phone: normalized } });
    if (!user) {
      throw new BadRequestException('Foydalanuvchi topilmadi');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetOtp.update({
        where: { id: otp.id },
        data: { used: true },
      });
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, mustChangePassword: false },
      });
      await tx.auditLog.create({
        data: {
          schoolId: user.schoolId,
          userId: user.id,
          action: 'PASSWORD_RESET',
          entity: 'User',
          entityId: user.id,
        },
      });
    });

    return { success: true };
  }

  async updatePreferences(
    userId: string,
    prefs: { locale?: string; theme?: string; fontSize?: string; nameFormat?: string },
  ) {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(prefs.locale ? { locale: prefs.locale } : {}),
        ...(prefs.theme ? { theme: prefs.theme } : {}),
        ...(prefs.fontSize ? { fontSize: prefs.fontSize } : {}),
        ...(prefs.nameFormat ? { nameFormat: prefs.nameFormat } : {}),
      },
      select: {
        id: true,
        locale: true,
        theme: true,
        fontSize: true,
        nameFormat: true,
      },
    });
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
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
        roles: { include: { role: { include: { permissions: true } } } },
        permissionOverrides: true,
        studentProfile: {
          include: {
            schoolClass: { select: { id: true, name: true, gradeLevel: true } },
          },
        },
        parentLinks: {
          include: {
            student: {
              include: {
                user: { select: { id: true, firstName: true, lastName: true } },
                schoolClass: { select: { id: true, name: true, gradeLevel: true } },
              },
            },
          },
        },
      },
    });

    if (!user) return null;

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

    return {
      ...user,
      roleSlugs: user.roles.map((r) => r.role.slug),
      permissions: Array.from(effective),
      children: user.parentLinks.map((pl) => ({
        id: pl.student.id,
        studentCode: pl.student.studentCode,
        firstName: pl.student.user.firstName,
        lastName: pl.student.user.lastName,
        classId: pl.student.classId,
        className: pl.student.schoolClass?.name ?? '',
        gradeLevel: pl.student.schoolClass?.gradeLevel ?? 0,
        totalStars: pl.student.totalStars,
        spendablePoints: pl.student.spendablePoints,
        lifetimePoints: pl.student.lifetimePoints,
        relationship: pl.relationship,
      })),
    };
  }
}
