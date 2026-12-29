import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { calculateUzbekSchoolMetrics } from '@maktab/shared';
import { PrismaService } from '../../common/prisma.service';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  PermissionGuard,
  RequirePermission,
} from '../../common/auth.guard';

@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('academic')
export class AcademicController {
  constructor(private readonly prisma: PrismaService) {}

  private requireSchool(user: AuthUser): string {
    if (!user.schoolId) throw new BadRequestException('School context required');
    return user.schoolId;
  }

  /** Role-aware dashboard KPI summary (30-day attendance, average grade, O'TM, classes) */
  @Get('dashboard')
  async getDashboard(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);

    const [studentCount, classCount, teacherCount, attendances, grades] =
      await Promise.all([
        this.prisma.studentProfile.count({ where: { schoolId, status: 'STUDYING' } }),
        this.prisma.schoolClass.count({ where: { schoolId } }),
        this.prisma.userRole.count({
          where: { role: { schoolId, slug: 'teacher' } },
        }),
        this.prisma.attendance.findMany({
          where: { schoolId, markedAt: { gte: thirtyDaysAgo } },
          select: { status: true },
        }),
        this.prisma.grade.findMany({
          where: { schoolId, date: { gte: thirtyDaysAgo } },
          select: { value: true },
        }),
      ]);

    const presentOrLate = attendances.filter(
      (a) => a.status === 'PRESENT' || a.status === 'LATE',
    ).length;
    const attendancePercent =
      attendances.length > 0
        ? Number(((presentOrLate / attendances.length) * 100).toFixed(1))
        : 100;

    const metrics = calculateUzbekSchoolMetrics(grades.map((g) => g.value));

    return {
      studentCount,
      classCount,
      teacherCount,
      attendancePercent,
      averageGrade: metrics.average,
      qualityPercent: metrics.qualityPercent,
      otmPercent: metrics.otmPercent,
      attendanceBreakdown: {
        present: attendances.filter((a) => a.status === 'PRESENT').length,
        late: attendances.filter((a) => a.status === 'LATE').length,
        excused: attendances.filter((a) => a.status === 'EXCUSED').length,
        absent: attendances.filter((a) => a.status === 'ABSENT').length,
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
}
