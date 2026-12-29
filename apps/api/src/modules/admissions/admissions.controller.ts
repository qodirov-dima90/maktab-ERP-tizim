import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { StudentStatus } from '@maktab/db';
import { PrismaService } from '../../common/prisma.service';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  PermissionGuard,
  RequirePermission,
} from '../../common/auth.guard';
import { generateTempPassword, slugifyNamePart } from '../users/users.service';

@Controller('admissions')
export class AdmissionsController {
  constructor(private readonly prisma: PrismaService) {}

  private requireSchool(user: AuthUser): string {
    if (!user.schoolId) throw new BadRequestException('School context required');
    return user.schoolId;
  }

  /** Public unauthenticated application submission for website/social links */
  @Post('public/:schoolSlug')
  async submitPublicApplication(
    @Param('schoolSlug') schoolSlug: string,
    @Body()
    body: {
      childName: string;
      targetGrade: number;
      parentName: string;
      parentPhone: string;
      notes?: string;
    },
  ) {
    const school = await this.prisma.school.findUnique({ where: { slug: schoolSlug } });
    if (!school) throw new NotFoundException('Maktab topilmadi');

    if (!body.childName?.trim() || !body.parentName?.trim() || !body.parentPhone?.trim()) {
      throw new BadRequestException("Farzand ismi, ota-ona ismi va telefon raqami majburiy");
    }

    const count = await this.prisma.admissionApplication.count({ where: { schoolId: school.id } });
    const appNumber = `APP-2026-${String(count + 1).padStart(3, '0')}`;

    const created = await this.prisma.admissionApplication.create({
      data: {
        schoolId: school.id,
        appNumber,
        childName: body.childName.trim(),
        targetGrade: Number(body.targetGrade || 1),
        parentName: body.parentName.trim(),
        parentPhone: body.parentPhone.replace(/[\s()-]+/g, ''),
        stage: 'NEW',
        notes: body.notes?.trim() || null,
      },
    });

    return {
      appNumber: created.appNumber,
      stage: created.stage,
      schoolName: school.name,
      message: 'Arizangiz muvaffaqiyatli qabul qilindi!',
    };
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Get()
  async listApplications(
    @CurrentUser() user: AuthUser,
    @Query('stage') stage?: string,
    @Query('search') search?: string,
  ) {
    const schoolId = this.requireSchool(user);
    const q = search?.trim();
    const [allForCounts, filtered] = await Promise.all([
      this.prisma.admissionApplication.findMany({
        where: { schoolId },
        select: { stage: true },
      }),
      this.prisma.admissionApplication.findMany({
        where: {
          schoolId,
          ...(stage && stage !== 'ALL' ? { stage } : {}),
          ...(q
            ? {
                OR: [
                  { childName: { contains: q, mode: 'insensitive' } },
                  { parentName: { contains: q, mode: 'insensitive' } },
                  { parentPhone: { contains: q, mode: 'insensitive' } },
                  { appNumber: { contains: q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const stages = ['NEW', 'CONTACTED', 'INTERVIEW', 'ACCEPTED', 'WAITLIST', 'REJECTED', 'ENROLLED'];
    const stageCounts: Record<string, number> = { ALL: allForCounts.length };
    for (const s of stages) {
      stageCounts[s] = allForCounts.filter((a) => a.stage === s).length;
    }

    return { stageCounts, applications: filtered };
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('admissions:create')
  @Post()
  async createApplication(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      childName: string;
      targetGrade: number;
      parentName: string;
      parentPhone: string;
      notes?: string;
    },
  ) {
    const schoolId = this.requireSchool(user);
    const count = await this.prisma.admissionApplication.count({ where: { schoolId } });
    const appNumber = `APP-2026-${String(count + 1).padStart(3, '0')}`;
    return this.prisma.admissionApplication.create({
      data: {
        schoolId,
        appNumber,
        childName: body.childName.trim(),
        targetGrade: Number(body.targetGrade || 1),
        parentName: body.parentName.trim(),
        parentPhone: body.parentPhone.replace(/[\s()-]+/g, ''),
        stage: 'NEW',
        notes: body.notes?.trim() || null,
      },
    });
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('admissions:edit')
  @Patch(':id/stage')
  async updateStage(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { stage: string; notes?: string },
  ) {
    const schoolId = this.requireSchool(user);
    const app = await this.prisma.admissionApplication.findFirst({ where: { id, schoolId } });
    if (!app) throw new NotFoundException('Ariza topilmadi');

    return this.prisma.admissionApplication.update({
      where: { id: app.id },
      data: { stage: body.stage, ...(body.notes !== undefined ? { notes: body.notes } : {}) },
    });
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('admissions:edit')
  @Post(':id/enroll')
  async enrollApplication(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { classId?: string },
  ) {
    const schoolId = this.requireSchool(user);
    const app = await this.prisma.admissionApplication.findFirst({ where: { id, schoolId } });
    if (!app) throw new NotFoundException('Ariza topilmadi');
    if (app.stage === 'ENROLLED') {
      throw new BadRequestException("Ushbu ariza allaqachon o'quvchiga aylantirilgan");
    }

    const cls = body.classId
      ? await this.prisma.schoolClass.findFirst({ where: { id: body.classId, schoolId } })
      : (await this.prisma.schoolClass.findFirst({ where: { schoolId, gradeLevel: app.targetGrade } })) ??
        (await this.prisma.schoolClass.findFirst({ where: { schoolId } }));

    const nameParts = app.childName.trim().split(/\s+/);
    const lastName = nameParts[0] || 'Student';
    const firstName = nameParts.slice(1).join(' ') || 'Yangi';

    const studentRole = await this.prisma.role.findFirst({ where: { schoolId, slug: 'student' } });
    const parentRole = await this.prisma.role.findFirst({ where: { schoolId, slug: 'parent' } });

    return this.prisma.$transaction(async (tx) => {
      const baseLogin = `${slugifyNamePart(lastName) || 'student'}.${slugifyNamePart(firstName) || 'new'}`;
      let login = baseLogin;
      let suffix = 1;
      while (await tx.user.findUnique({ where: { login }, select: { id: true } })) {
        suffix++;
        login = `${baseLogin}${suffix}`;
      }

      const tempPassword = generateTempPassword(8);
      const passwordHash = await bcrypt.hash(tempPassword, 10);

      const sUser = await tx.user.create({
        data: {
          schoolId,
          login,
          passwordHash,
          mustChangePassword: true,
          firstName,
          lastName,
          ...(studentRole ? { roles: { create: [{ roleId: studentRole.id }] } } : {}),
        },
      });

      const count = await tx.studentProfile.count({ where: { schoolId } });
      const studentCode = `26-${String(count + 1).padStart(4, '0')}`;
      const studentProfile = await tx.studentProfile.create({
        data: {
          schoolId,
          userId: sUser.id,
          studentCode,
          classId: cls?.id || null,
          status: StudentStatus.STUDYING,
        },
      });

      let parentUser = await tx.user.findFirst({
        where: { schoolId, phone: app.parentPhone },
      });
      let parentCredentials: { login: string; tempPassword: string } | null = null;

      if (!parentUser) {
        const pParts = app.parentName.trim().split(/\s+/);
        const pLast = pParts[0] || lastName;
        const pFirst = pParts.slice(1).join(' ') || 'Ota-ona';
        const pBase = `p.${slugifyNamePart(pLast) || 'parent'}.${slugifyNamePart(pFirst) || 'new'}`;
        let pLogin = pBase;
        let pSuffix = 1;
        while (await tx.user.findUnique({ where: { login: pLogin }, select: { id: true } })) {
          pSuffix++;
          pLogin = `${pBase}${pSuffix}`;
        }
        const pTemp = generateTempPassword(8);
        const pHash = await bcrypt.hash(pTemp, 10);
        parentUser = await tx.user.create({
          data: {
            schoolId,
            login: pLogin,
            passwordHash: pHash,
            mustChangePassword: true,
            firstName: pFirst,
            lastName: pLast,
            phone: app.parentPhone,
            ...(parentRole ? { roles: { create: [{ roleId: parentRole.id }] } } : {}),
          },
        });
        parentCredentials = { login: pLogin, tempPassword: pTemp };
      }

      await tx.parentStudent.upsert({
        where: { parentId_studentId: { parentId: parentUser.id, studentId: studentProfile.id } },
        update: {},
        create: { parentId: parentUser.id, studentId: studentProfile.id, relationship: 'PARENT' },
      });

      const updatedApp = await tx.admissionApplication.update({
        where: { id: app.id },
        data: { stage: 'ENROLLED' },
      });

      await tx.auditLog.create({
        data: {
          schoolId,
          userId: user.sub,
          action: 'APPLICATION_ENROLLED',
          entity: 'AdmissionApplication',
          entityId: app.id,
          newValue: { studentCode, login, className: cls?.name },
        },
      });

      return {
        application: updatedApp,
        student: { id: studentProfile.id, studentCode, className: cls?.name ?? '', login, tempPassword },
        parentCredentials,
      };
    });
  }
}
