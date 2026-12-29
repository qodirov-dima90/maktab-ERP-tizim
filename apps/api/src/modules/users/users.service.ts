import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { StudentStatus, UserStatus } from '@maktab/db';
import { PrismaService } from '../../common/prisma.service';

export function generateTempPassword(length = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function slugifyNamePart(value: string): string {
  return value
    .toLowerCase()
    .replace(/['`’ʻ]/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async generateUniqueLogin(lastName: string, firstName: string): Promise<string> {
    const base = `${slugifyNamePart(lastName) || 'user'}.${slugifyNamePart(firstName) || 'maktab'}`;
    let candidate = base;
    let suffix = 1;
    while (await this.prisma.user.findUnique({ where: { login: candidate }, select: { id: true } })) {
      suffix += 1;
      candidate = `${base}${suffix}`;
    }
    return candidate;
  }

  async listUsers(
    schoolId: string,
    filters: { role?: string; classId?: string; search?: string },
  ) {
    const search = filters.search?.trim();
    const users = await this.prisma.user.findMany({
      where: {
        schoolId,
        ...(filters.role
          ? { roles: { some: { role: { slug: filters.role } } } }
          : {}),
        ...(filters.classId
          ? { studentProfile: { classId: filters.classId } }
          : {}),
        ...(search
          ? {
              OR: [
                { firstName: { contains: search, mode: 'insensitive' } },
                { lastName: { contains: search, mode: 'insensitive' } },
                { login: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        login: true,
        firstName: true,
        lastName: true,
        middleName: true,
        phone: true,
        email: true,
        status: true,
        mustChangePassword: true,
        lastLoginAt: true,
        createdAt: true,
        roles: { include: { role: { select: { id: true, slug: true, nameUzLatn: true } } } },
        studentProfile: {
          select: {
            id: true,
            studentCode: true,
            status: true,
            classId: true,
            schoolClass: { select: { id: true, name: true, gradeLevel: true } },
          },
        },
        staffProfile: {
          select: { id: true, department: true, position: true, isWorking: true },
        },
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
    return users;
  }

  async createUser(
    schoolId: string,
    actorId: string,
    body: {
      firstName: string;
      lastName: string;
      middleName?: string;
      phone?: string;
      email?: string;
      login?: string;
      roleSlugs?: string[];
      classId?: string;
      studentCode?: string;
      isDemo?: boolean;
      department?: string;
      position?: string;
    },
  ) {
    if (!body.firstName?.trim() || !body.lastName?.trim()) {
      throw new BadRequestException('Ism va familiya majburiy');
    }

    const login = body.login?.trim()
      ? body.login.trim().toLowerCase()
      : await this.generateUniqueLogin(body.lastName, body.firstName);

    const existing = await this.prisma.user.findUnique({ where: { login } });
    if (existing) {
      throw new BadRequestException(`Login allaqachon band: ${login}`);
    }

    const tempPassword = generateTempPassword(8);
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    const targetSlugs = body.roleSlugs?.length ? body.roleSlugs : ['student'];

    const roleRows = await this.prisma.role.findMany({
      where: { schoolId, slug: { in: targetSlugs } },
    });

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          schoolId,
          login,
          passwordHash,
          mustChangePassword: true,
          firstName: body.firstName.trim(),
          lastName: body.lastName.trim(),
          middleName: body.middleName?.trim() || null,
          phone: body.phone?.replace(/[\s()-]+/g, '') || null,
          email: body.email?.trim() || null,
          roles: {
            create: roleRows.map((r) => ({ roleId: r.id })),
          },
        },
        select: {
          id: true,
          login: true,
          firstName: true,
          lastName: true,
          middleName: true,
          phone: true,
          status: true,
          mustChangePassword: true,
          roles: { include: { role: true } },
        },
      });

      if (targetSlugs.includes('student')) {
        const count = await tx.studentProfile.count({ where: { schoolId } });
        const studentCode = body.studentCode?.trim() || `26-${String(count + 1).padStart(4, '0')}`;
        await tx.studentProfile.create({
          data: {
            schoolId,
            userId: created.id,
            studentCode,
            classId: body.classId || null,
            status: body.isDemo ? StudentStatus.DEMO : StudentStatus.STUDYING,
            demoUntil: body.isDemo ? new Date(Date.now() + 7 * 86400000) : null,
          },
        });
      }

      if (targetSlugs.some((s) => ['teacher', 'deputy', 'super_admin', 'hr_manager', 'finance_manager', 'chef', 'warehouse_keeper', 'manager'].includes(s))) {
        await tx.staffProfile.create({
          data: {
            schoolId,
            userId: created.id,
            department: body.department || null,
            position: body.position || null,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          schoolId,
          userId: actorId,
          action: 'USER_CREATED',
          entity: 'User',
          entityId: created.id,
          newValue: { login: created.login, roles: targetSlugs },
        },
      });

      return created;
    });

    return { user, tempPassword };
  }

  async bulkIssueCredentials(
    schoolId: string,
    actorId: string,
    body: { userIds?: string[]; classId?: string; includeKidsGrades?: boolean },
  ) {
    const school = await this.prisma.school.findUnique({ where: { id: schoolId } });
    const maxKidsGrade = school?.kidsModeMaxGrade ?? 4;

    const users = await this.prisma.user.findMany({
      where: {
        schoolId,
        status: UserStatus.ACTIVE,
        ...(body.userIds?.length
          ? { id: { in: body.userIds } }
          : {
              lastLoginAt: null,
              ...(body.classId ? { studentProfile: { classId: body.classId } } : {}),
            }),
      },
      include: {
        studentProfile: {
          include: { schoolClass: { select: { name: true, gradeLevel: true } } },
        },
      },
    });

    const filtered = users.filter((u) => {
      if (body.userIds?.length || body.includeKidsGrades) return true;
      if (u.studentProfile?.schoolClass) {
        return u.studentProfile.schoolClass.gradeLevel > maxKidsGrade;
      }
      return true;
    });

    const issued: Array<{
      userId: string;
      fullName: string;
      className: string;
      login: string;
      tempPassword: string;
    }> = [];

    for (const u of filtered) {
      const tempPassword = generateTempPassword(8);
      const passwordHash = await bcrypt.hash(tempPassword, 10);
      await this.prisma.user.update({
        where: { id: u.id },
        data: { passwordHash, mustChangePassword: true },
      });
      issued.push({
        userId: u.id,
        fullName: `${u.lastName} ${u.firstName}`,
        className: u.studentProfile?.schoolClass?.name ?? '',
        login: u.login,
        tempPassword,
      });
    }

    await this.prisma.auditLog.create({
      data: {
        schoolId,
        userId: actorId,
        action: 'CREDENTIALS_BULK_ISSUED',
        entity: 'User',
        newValue: { count: issued.length },
      },
    });

    return { count: issued.length, issued };
  }

  async resetSinglePassword(schoolId: string, actorId: string, targetUserId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: targetUserId, schoolId },
    });
    if (!user) throw new NotFoundException('Foydalanuvchi topilmadi');

    const tempPassword = generateTempPassword(8);
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, mustChangePassword: true },
    });

    await this.prisma.auditLog.create({
      data: {
        schoolId,
        userId: actorId,
        action: 'PASSWORD_RESET_BY_ADMIN',
        entity: 'User',
        entityId: user.id,
      },
    });

    return { login: user.login, tempPassword };
  }

  async updateStatus(
    schoolId: string,
    actorId: string,
    targetUserId: string,
    status: UserStatus,
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id: targetUserId, schoolId },
    });
    if (!user) throw new NotFoundException('Foydalanuvchi topilmadi');

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { status },
      select: { id: true, login: true, status: true },
    });

    await this.prisma.auditLog.create({
      data: {
        schoolId,
        userId: actorId,
        action: 'USER_STATUS_UPDATED',
        entity: 'User',
        entityId: user.id,
        oldValue: { status: user.status },
        newValue: { status },
      },
    });

    return updated;
  }
}
