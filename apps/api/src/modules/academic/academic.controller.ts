import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AttendanceStatus, StudentStatus } from '@maktab/db';
import { calculateUzbekSchoolMetrics } from '@maktab/shared';
import { PrismaService } from '../../common/prisma.service';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  PermissionGuard,
  RequirePermission,
} from '../../common/auth.guard';
import { generateTempPassword, slugifyNamePart } from '../users/users.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('academic')
export class AcademicController {
  constructor(private readonly prisma: PrismaService) {}

  private requireSchool(user: AuthUser): string {
    if (!user.schoolId) throw new BadRequestException('School context required');
    return user.schoolId;
  }

  /** Role-aware dashboard KPI summary (30-day attendance, average grade, O'TM, classes, Action Center) */
  @Get('dashboard')
  async getDashboard(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);

    // Compute current weekday in Tashkent (UTC+5); fallback to Monday (1) on weekends
    const tashkentNow = new Date(Date.now() + 5 * 3600000);
    const jsDay = tashkentNow.getUTCDay();
    const targetDay = jsDay >= 1 && jsDay <= 5 ? jsDay : 1;

    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

    const [
      studentCount,
      classCount,
      teacherCount,
      classes,
      attendances,
      grades,
      todaySlots,
      openInvoices,
      pendingAdmissionsCount,
      openTasksCount,
      turnstileLogsToday,
      studyingStudents,
      absentToday,
      warehouseItems,
      kitchenMenus,
    ] = await Promise.all([
      this.prisma.studentProfile.count({ where: { schoolId, status: 'STUDYING' } }),
      this.prisma.schoolClass.count({ where: { schoolId } }),
      this.prisma.userRole.count({
        where: { role: { schoolId, slug: 'teacher' } },
      }),
      this.prisma.schoolClass.findMany({
        where: { schoolId },
        include: { _count: { select: { students: true } } },
        orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.attendance.findMany({
        where: { schoolId, markedAt: { gte: thirtyDaysAgo } },
        select: { status: true, markedAt: true, studentId: true },
      }),
      this.prisma.grade.findMany({
        where: { schoolId, date: { gte: thirtyDaysAgo } },
        select: { value: true, date: true, student: { select: { classId: true } } },
      }),
      this.prisma.timetableSlot.findMany({
        where: { schoolId, isActive: true, dayOfWeek: targetDay },
        include: {
          schoolClass: { select: { name: true } },
          subject: { select: { nameUzLatn: true } },
          teacher: { select: { firstName: true, lastName: true } },
          room: { select: { name: true } },
        },
        orderBy: [{ slotNumber: 'asc' }, { schoolClass: { name: 'asc' } }],
      }),
      this.prisma.invoice.findMany({
        where: { schoolId, status: { notIn: ['PAID', 'CANCELLED'] } },
        select: { amount: true, paidAmount: true, status: true, dueDate: true },
      }),
      this.prisma.admissionApplication.count({
        where: { schoolId, stage: { in: ['NEW', 'CONTACTED', 'INTERVIEW'] } },
      }),
      this.prisma.staffTask.count({
        where: { schoolId, status: { not: 'DONE' } },
      }),
      this.prisma.turnstileLog.findMany({
        where: { schoolId, tappedAt: { gte: dayStart, lt: dayEnd } },
        orderBy: { tappedAt: 'asc' },
      }),
      this.prisma.studentProfile.findMany({
        where: { schoolId, status: 'STUDYING' },
        select: {
          id: true,
          userId: true,
          user: { select: { firstName: true, lastName: true } },
          schoolClass: { select: { name: true } },
        },
      }),
      this.prisma.attendance.findMany({
        where: { schoolId, markedAt: { gte: dayStart, lt: dayEnd }, status: AttendanceStatus.ABSENT },
        select: { studentId: true },
      }),
      this.prisma.warehouseItem.findMany({
        where: { schoolId },
        select: { id: true, name: true, unit: true, balance: true },
      }),
      this.prisma.kitchenMenu.findMany({
        where: { schoolId },
        select: { portions: true, ingredients: true },
      }),
    ]);

    const presentCount = attendances.filter((a) => a.status === 'PRESENT').length;
    const lateCount = attendances.filter((a) => a.status === 'LATE').length;
    const excusedCount = attendances.filter((a) => a.status === 'EXCUSED').length;
    const absentCount = attendances.filter((a) => a.status === 'ABSENT').length;

    const attendancePercent =
      attendances.length > 0
        ? Number((((presentCount + lateCount) / attendances.length) * 100).toFixed(1))
        : 100;

    const metrics = calculateUzbekSchoolMetrics(grades.map((g) => g.value));

    // Real per-class performance
    const classAverages = classes.map((cls) => {
      const clsGrades = grades
        .filter((g) => g.student?.classId === cls.id)
        .map((g) => g.value);
      const clsMetrics = calculateUzbekSchoolMetrics(clsGrades);
      return {
        classId: cls.id,
        className: cls.name,
        gradeLevel: cls.gradeLevel,
        studentCount: cls._count.students,
        averageGrade: clsMetrics.average,
        qualityPercent: clsMetrics.qualityPercent,
        otmPercent: clsMetrics.otmPercent,
        gradeCount: clsGrades.length,
      };
    });

    // Grade distribution (5 / 4 / 3 / 2)
    const totalGrades = grades.length;
    const gradeDistribution = {
      total: totalGrades,
      buckets: [5, 4, 3, 2].map((grade) => {
        const count = grades.filter((g) => Math.round(g.value) === grade).length;
        return {
          grade,
          count,
          percent: totalGrades > 0 ? Math.round((count / totalGrades) * 100) : 0,
        };
      }),
    };

    // Daily attendance series (last 14 recorded days)
    const byDate = new Map<string, { presentOrLate: number; total: number }>();
    for (const a of attendances) {
      const iso = a.markedAt.toISOString().slice(0, 10);
      const cur = byDate.get(iso) ?? { presentOrLate: 0, total: 0 };
      cur.total += 1;
      if (a.status === 'PRESENT' || a.status === 'LATE') cur.presentOrLate += 1;
      byDate.set(iso, cur);
    }
    const dailyAttendance = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, stats]) => ({
        date,
        label: `${date.slice(8, 10)}.${date.slice(5, 7)}`,
        percent: stats.total > 0 ? Number(((stats.presentOrLate / stats.total) * 100).toFixed(1)) : 100,
        total: stats.total,
      }));

    // Today's lessons strictly for targetDay
    const todayLessons = todaySlots.map((s) => ({
      id: s.id,
      slotNumber: s.slotNumber,
      startTime: s.startTime,
      endTime: s.endTime,
      className: s.schoolClass.name,
      subject: s.subject.nameUzLatn,
      teacher: `${s.teacher.lastName} ${s.teacher.firstName}`,
      room: s.room?.name ?? '',
    }));

    // Action Center: Finance debt (convert BigInt via Number)
    let debtorsCount = 0;
    let totalDebtUzs = 0;
    for (const inv of openInvoices) {
      const remaining = Math.max(0, Number(inv.amount) - Number(inv.paidAmount));
      if (remaining > 0) {
        debtorsCount += 1;
        totalDebtUzs += remaining;
      }
    }

    // Action Center: Turnstile cross-check ("Entered school, marked ABSENT in class")
    const absentStudentIds = new Set(absentToday.map((a) => a.studentId));
    const logsByUser = new Map<string, Array<{ direction: string }>>();
    for (const log of turnstileLogsToday) {
      const arr = logsByUser.get(log.userId) ?? [];
      arr.push({ direction: log.direction });
      logsByUser.set(log.userId, arr);
    }
    const turnstileAlerts: Array<{ fullName: string; className: string }> = [];
    for (const st of studyingStudents) {
      const stLogs = logsByUser.get(st.userId) ?? [];
      const firstIn = stLogs.some((l) => l.direction === 'IN');
      const lastDir = stLogs[stLogs.length - 1]?.direction;
      if (firstIn && lastDir !== 'OUT' && absentStudentIds.has(st.id)) {
        turnstileAlerts.push({
          fullName: `${st.user.lastName} ${st.user.firstName}`,
          className: st.schoolClass?.name ?? '',
        });
      }
    }

    // Action Center: Kitchen sufficiency (1 day)
    const requiredByItem = new Map<string, number>();
    for (const m of kitchenMenus) {
      const ings = (m.ingredients as unknown as Array<{ itemId: string; gramsPerPortion: number }>) ?? [];
      for (const ing of ings) {
        const neededKg = (Number(ing.gramsPerPortion) * m.portions) / 1000;
        requiredByItem.set(ing.itemId, (requiredByItem.get(ing.itemId) ?? 0) + neededKg);
      }
    }
    const shortages: Array<{ name: string; diff: number; unit: string }> = [];
    for (const item of warehouseItems) {
      const needed = Number((requiredByItem.get(item.id) ?? 0).toFixed(1));
      if (needed <= 0) continue;
      const diff = Number((item.balance - needed).toFixed(1));
      if (diff < 0) shortages.push({ name: item.name, diff, unit: item.unit });
    }
    shortages.sort((a, b) => a.diff - b.diff);

    return {
      studentCount,
      classCount,
      teacherCount,
      attendancePercent,
      averageGrade: metrics.average,
      qualityPercent: metrics.qualityPercent,
      otmPercent: metrics.otmPercent,
      attendanceBreakdown: {
        present: presentCount,
        late: lateCount,
        excused: excusedCount,
        absent: absentCount,
      },
      classAverages,
      gradeDistribution,
      dailyAttendance,
      todayDayOfWeek: targetDay,
      todayLessons,
      actionCenter: {
        turnstileNotInClassCount: turnstileAlerts.length,
        turnstileAlerts: turnstileAlerts.slice(0, 5),
        debtorsCount,
        totalDebtUzs,
        pendingAdmissionsCount,
        kitchenShortagesCount: shortages.length,
        topKitchenShortage: shortages[0] ?? null,
        openTasksCount,
      },
    };
  }

  /** Full school master structure for Data Entry tab */
  @Get('structure')
  async getStructure(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    const [branches, buildings, rooms, academicYears, classes, subjects, studentCount, parentCount, staffCount] =
      await Promise.all([
        this.prisma.branch.findMany({ where: { schoolId }, orderBy: { name: 'asc' } }),
        this.prisma.building.findMany({
          where: { schoolId },
          include: { branch: { select: { id: true, name: true } } },
          orderBy: { name: 'asc' },
        }),
        this.prisma.room.findMany({
          where: { schoolId },
          include: { building: { select: { id: true, name: true } } },
          orderBy: { name: 'asc' },
        }),
        this.prisma.academicYear.findMany({
          where: { schoolId },
          include: { quarters: { orderBy: { number: 'asc' } } },
          orderBy: { startDate: 'desc' },
        }),
        this.prisma.schoolClass.findMany({
          where: { schoolId },
          include: {
            homeroomTeacher: { select: { id: true, firstName: true, lastName: true } },
            _count: { select: { students: true } },
          },
          orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }],
        }),
        this.prisma.subject.findMany({ where: { schoolId }, orderBy: { nameUzLatn: 'asc' } }),
        this.prisma.studentProfile.count({ where: { schoolId } }),
        this.prisma.userRole.count({ where: { role: { schoolId, slug: 'parent' } } }),
        this.prisma.userRole.count({ where: { role: { schoolId, slug: 'teacher' } } }),
      ]);

    return {
      branches,
      buildings,
      rooms,
      academicYears,
      classes,
      subjects,
      counts: {
        branches: branches.length,
        buildings: buildings.length,
        rooms: rooms.length,
        subjects: subjects.length,
        classes: classes.length,
        students: studentCount,
        parents: parentCount,
        teachers: staffCount,
      },
    };
  }

  @Get('classes')
  async listClasses(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    return this.prisma.schoolClass.findMany({
      where: { schoolId },
      include: {
        homeroomTeacher: { select: { id: true, firstName: true, lastName: true } },
        _count: { select: { students: true } },
      },
      orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }],
    });
  }

  @Get('subjects')
  async listSubjects(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    return this.prisma.subject.findMany({
      where: { schoolId },
      orderBy: { nameUzLatn: 'asc' },
    });
  }

  @Get('students')
  async listStudents(
    @CurrentUser() user: AuthUser,
    @Query('classId') classId?: string,
  ) {
    const schoolId = this.requireSchool(user);
    return this.prisma.studentProfile.findMany({
      where: { schoolId, ...(classId ? { classId } : {}) },
      include: {
        user: { select: { id: true, login: true, firstName: true, lastName: true, middleName: true, lastLoginAt: true } },
        schoolClass: { select: { id: true, name: true, gradeLevel: true } },
      },
      orderBy: { studentCode: 'asc' },
    });
  }

  @Get('timetable')
  async getTimetable(
    @CurrentUser() user: AuthUser,
    @Query('classId') classId?: string,
  ) {
    const schoolId = this.requireSchool(user);
    return this.prisma.timetableSlot.findMany({
      where: { schoolId, isActive: true, ...(classId ? { classId } : {}) },
      include: {
        schoolClass: { select: { id: true, name: true } },
        subject: { select: { id: true, nameUzLatn: true, nameUzCyrl: true, nameRu: true, nameEn: true } },
        teacher: { select: { id: true, firstName: true, lastName: true } },
        room: { select: { id: true, name: true } },
      },
      orderBy: [{ dayOfWeek: 'asc' }, { slotNumber: 'asc' }],
    });
  }

  @RequirePermission('data_entry:create')
  @Post('branches')
  async createBranch(
    @CurrentUser() user: AuthUser,
    @Body() body: { name: string; address?: string; phone?: string },
  ) {
    const schoolId = this.requireSchool(user);
    return this.prisma.branch.create({
      data: { schoolId, name: body.name, address: body.address, phone: body.phone },
    });
  }

  @RequirePermission('data_entry:create')
  @Post('buildings')
  async createBuilding(
    @CurrentUser() user: AuthUser,
    @Body() body: { branchId: string; name: string; floorCount?: number },
  ) {
    const schoolId = this.requireSchool(user);
    return this.prisma.building.create({
      data: {
        schoolId,
        branchId: body.branchId,
        name: body.name.trim(),
        floorCount: body.floorCount ? Number(body.floorCount) : 1,
      },
    });
  }

  @RequirePermission('data_entry:create')
  @Post('rooms')
  async createRoom(
    @CurrentUser() user: AuthUser,
    @Body() body: { buildingId: string; name: string; floor?: number; capacity?: number; roomType?: string },
  ) {
    const schoolId = this.requireSchool(user);
    return this.prisma.room.create({
      data: {
        schoolId,
        buildingId: body.buildingId,
        name: body.name.trim(),
        floor: body.floor ? Number(body.floor) : 1,
        capacity: body.capacity ? Number(body.capacity) : 24,
        roomType: body.roomType || 'CLASSROOM',
      },
    });
  }

  @RequirePermission('data_entry:create')
  @Post('classes')
  async createClass(
    @CurrentUser() user: AuthUser,
    @Body() body: { branchId: string; academicYearId: string; name: string; gradeLevel: number; capacity?: number; homeroomTeacherId?: string },
  ) {
    const schoolId = this.requireSchool(user);
    return this.prisma.schoolClass.create({
      data: {
        schoolId,
        branchId: body.branchId,
        academicYearId: body.academicYearId,
        name: body.name.trim(),
        gradeLevel: Number(body.gradeLevel),
        capacity: body.capacity ? Number(body.capacity) : 24,
        homeroomTeacherId: body.homeroomTeacherId || null,
      },
    });
  }

  @RequirePermission('data_entry:create')
  @Post('subjects')
  async createSubject(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      nameUzLatn: string;
      nameUzCyrl?: string;
      nameRu?: string;
      nameEn?: string;
      isHardSubject?: boolean;
      isSplittable?: boolean;
    },
  ) {
    const schoolId = this.requireSchool(user);
    return this.prisma.subject.create({
      data: { schoolId, ...body },
    });
  }

  /** Bulk CSV/Excel student import with dry-run validation preview */
  @RequirePermission('data_entry:create')
  @Post('students/import-csv')
  async importStudentsCsv(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      dryRun?: boolean;
      rows: Array<{
        firstName: string;
        lastName: string;
        middleName?: string;
        className: string;
        parentName?: string;
        parentPhone?: string;
        isDemo?: boolean;
      }>;
    },
  ) {
    const schoolId = this.requireSchool(user);
    const inputRows = Array.isArray(body.rows) ? body.rows : [];
    const dryRun = body.dryRun !== false;

    const classes = await this.prisma.schoolClass.findMany({
      where: { schoolId },
      select: { id: true, name: true },
    });
    const classByName = new Map(classes.map((c) => [c.name.trim().toLowerCase(), c]));

    const existingStudents = await this.prisma.studentProfile.findMany({
      where: { schoolId },
      include: {
        user: { select: { firstName: true, lastName: true } },
        schoolClass: { select: { name: true } },
      },
    });
    const existingKeys = new Set(
      existingStudents.map(
        (s) =>
          `${s.user.firstName.trim().toLowerCase()}|${s.user.lastName.trim().toLowerCase()}|${(s.schoolClass?.name ?? '').trim().toLowerCase()}`,
      ),
    );
    const seenInPayload = new Set<string>();

    const errors: Array<{ row: number; message: string }> = [];
    const validRows: Array<{
      row: number;
      firstName: string;
      lastName: string;
      middleName?: string;
      classId: string;
      className: string;
      parentName?: string;
      parentPhone?: string;
      isDemo?: boolean;
    }> = [];

    inputRows.forEach((raw, idx) => {
      const rowNum = idx + 1;
      const firstName = (raw.firstName ?? '').trim();
      const lastName = (raw.lastName ?? '').trim();
      const className = (raw.className ?? '').trim();
      const parentPhone = (raw.parentPhone ?? '').replace(/[\s()-]+/g, '');

      if (!firstName || !lastName) {
        errors.push({ row: rowNum, message: 'Ism va familiya majburiy' });
        return;
      }

      const cls = classByName.get(className.toLowerCase());
      if (!cls) {
        errors.push({ row: rowNum, message: `Sinf topilmadi: "${className}"` });
        return;
      }

      if (parentPhone && parentPhone.replace(/\D/g, '').length < 9) {
        errors.push({ row: rowNum, message: `Telefon raqami to'liq emas: "${raw.parentPhone}"` });
        return;
      }

      const dupKey = `${firstName.toLowerCase()}|${lastName.toLowerCase()}|${cls.name.toLowerCase()}`;
      if (existingKeys.has(dupKey) || seenInPayload.has(dupKey)) {
        errors.push({ row: rowNum, message: `Bu o'quvchi ro'yxatda bor: ${lastName} ${firstName} (${cls.name})` });
        return;
      }
      seenInPayload.add(dupKey);

      validRows.push({
        row: rowNum,
        firstName,
        lastName,
        middleName: raw.middleName?.trim() || undefined,
        classId: cls.id,
        className: cls.name,
        parentName: raw.parentName?.trim() || undefined,
        parentPhone: parentPhone || undefined,
        isDemo: Boolean(raw.isDemo),
      });
    });

    if (dryRun) {
      return {
        dryRun: true,
        validCount: validRows.length,
        errorCount: errors.length,
        errors,
        preview: validRows,
      };
    }

    const studentRole = await this.prisma.role.findFirst({ where: { schoolId, slug: 'student' } });
    const parentRole = await this.prisma.role.findFirst({ where: { schoolId, slug: 'parent' } });
    const baseCount = await this.prisma.studentProfile.count({ where: { schoolId } });

    const credentials: Array<{
      fullName: string;
      className: string;
      login: string;
      tempPassword: string;
      role: string;
    }> = [];

    await this.prisma.$transaction(async (tx) => {
      for (let i = 0; i < validRows.length; i++) {
        const r = validRows[i];
        const baseLogin = `${slugifyNamePart(r.lastName) || 'student'}.${slugifyNamePart(r.firstName) || 'user'}`;
        let login = baseLogin;
        let suffix = 1;
        while (await tx.user.findUnique({ where: { login }, select: { id: true } })) {
          suffix += 1;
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
            firstName: r.firstName,
            lastName: r.lastName,
            middleName: r.middleName || null,
            ...(studentRole ? { roles: { create: [{ roleId: studentRole.id }] } } : {}),
          },
        });

        const studentCode = `26-${String(baseCount + i + 1).padStart(4, '0')}`;
        const studentProfile = await tx.studentProfile.create({
          data: {
            schoolId,
            userId: sUser.id,
            studentCode,
            classId: r.classId,
            status: r.isDemo ? StudentStatus.DEMO : StudentStatus.STUDYING,
            demoUntil: r.isDemo ? new Date(Date.now() + 7 * 86400000) : null,
          },
        });

        credentials.push({
          fullName: `${r.lastName} ${r.firstName}`,
          className: r.className,
          login,
          tempPassword,
          role: 'student',
        });

        if (r.parentPhone) {
          let parentUser = await tx.user.findFirst({
            where: { schoolId, phone: r.parentPhone },
          });

          if (!parentUser) {
            const pParts = (r.parentName || `Ota-ona ${r.lastName}`).split(/\s+/);
            const pFirst = pParts[0] || 'Ota-ona';
            const pLast = pParts.slice(1).join(' ') || r.lastName;
            const pBase = `p.${slugifyNamePart(pLast) || 'parent'}.${slugifyNamePart(pFirst) || 'user'}`;
            let pLogin = pBase;
            let pSuffix = 1;
            while (await tx.user.findUnique({ where: { login: pLogin }, select: { id: true } })) {
              pSuffix += 1;
              pLogin = `${pBase}${pSuffix}`;
            }
            const pTempPass = generateTempPassword(8);
            const pHash = await bcrypt.hash(pTempPass, 10);
            parentUser = await tx.user.create({
              data: {
                schoolId,
                login: pLogin,
                passwordHash: pHash,
                mustChangePassword: true,
                firstName: pFirst,
                lastName: pLast,
                phone: r.parentPhone,
                ...(parentRole ? { roles: { create: [{ roleId: parentRole.id }] } } : {}),
              },
            });
            credentials.push({
              fullName: `${pLast} ${pFirst}`,
              className: r.className,
              login: pLogin,
              tempPassword: pTempPass,
              role: 'parent',
            });
          }

          await tx.parentStudent.upsert({
            where: { parentId_studentId: { parentId: parentUser.id, studentId: studentProfile.id } },
            update: {},
            create: { parentId: parentUser.id, studentId: studentProfile.id, relationship: 'PARENT' },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          schoolId,
          userId: user.sub,
          action: 'STUDENTS_BULK_IMPORTED',
          entity: 'StudentProfile',
          newValue: { createdCount: validRows.length, errorCount: errors.length },
        },
      });
    });

    return {
      dryRun: false,
      createdCount: validRows.length,
      errorCount: errors.length,
      errors,
      credentials,
    };
  }

  /** Audit log viewer (latest 100 entries) */
  @RequirePermission('audit:view')
  @Get('audit-logs')
  async getAuditLogs(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    return this.prisma.auditLog.findMany({
      where: { schoolId },
      include: {
        user: { select: { id: true, login: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
