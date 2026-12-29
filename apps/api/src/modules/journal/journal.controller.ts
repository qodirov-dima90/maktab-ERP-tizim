import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AttendanceStatus, GradeWorkType } from '@maktab/db';
import { isJournalDateLocked } from '@maktab/shared';
import { PrismaService } from '../../common/prisma.service';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  PermissionGuard,
  RequirePermission,
} from '../../common/auth.guard';

@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('journal')
export class JournalController {
  constructor(private readonly prisma: PrismaService) {}

  private requireSchool(user: AuthUser): string {
    if (!user.schoolId) throw new BadRequestException('School context required');
    return user.schoolId;
  }

  /** Fetch gradebook grid for a class + subject */
  @Get('grid')
  async getGradebookGrid(
    @CurrentUser() user: AuthUser,
    @Query('classId') classId: string,
    @Query('subjectId') subjectId: string,
  ) {
    const schoolId = this.requireSchool(user);
    const [students, grades, attendances] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where: { schoolId, classId },
        include: {
          user: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: { user: { lastName: 'asc' } },
      }),
      this.prisma.grade.findMany({
        where: { schoolId, subjectId, student: { classId } },
        orderBy: { date: 'asc' },
      }),
      this.prisma.attendance.findMany({
        where: { schoolId, student: { classId } },
        include: { lessonInstance: { select: { date: true } } },
      }),
    ]);

    return { students, grades, attendances };
  }

  /** Record a grade with midnight-lock enforcement + AuditLog */
  @RequirePermission('grades:create')
  @Post('grades')
  async recordGrade(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      studentId: string;
      subjectId: string;
      value: number;
      workType?: GradeWorkType;
      date?: string;
      comment?: string;
    },
  ) {
    const schoolId = this.requireSchool(user);
    const school = await this.prisma.school.findUnique({ where: { id: schoolId } });
    const gradeDate = body.date ? new Date(body.date) : new Date();

    const locked = isJournalDateLocked(
      gradeDate,
      school?.journalLockMidnight ?? true,
    );
    if (locked && !user.roles.includes('super_admin')) {
      throw new ForbiddenException("O'tgan kun jurnali 00:00 da qulflangan");
    }

    const grade = await this.prisma.grade.create({
      data: {
        schoolId,
        studentId: body.studentId,
        subjectId: body.subjectId,
        value: body.value,
        workType: body.workType || GradeWorkType.CLASSWORK,
        date: gradeDate,
        comment: body.comment,
        gradedById: user.sub,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        schoolId,
        userId: user.sub,
        action: 'GRADE_CREATED',
        entity: 'Grade',
        entityId: grade.id,
        newValue: { value: grade.value, workType: grade.workType, studentId: grade.studentId },
      },
    });

    return grade;
  }

  /** Mark attendance for a lesson */
  @RequirePermission('attendance:create')
  @Post('attendance')
  async markAttendance(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      lessonInstanceId: string;
      records: Array<{ studentId: string; status: AttendanceStatus; reason?: string }>;
    },
  ) {
    const schoolId = this.requireSchool(user);
    const results = await Promise.all(
      body.records.map((rec) =>
        this.prisma.attendance.upsert({
          where: {
            lessonInstanceId_studentId: {
              lessonInstanceId: body.lessonInstanceId,
              studentId: rec.studentId,
            },
          },
          update: { status: rec.status, reason: rec.reason, markedById: user.sub },
          create: {
            schoolId,
            lessonInstanceId: body.lessonInstanceId,
            studentId: rec.studentId,
            status: rec.status,
            reason: rec.reason,
            markedById: user.sub,
          },
        }),
      ),
    );
    return { updated: results.length };
  }

  /** List homeworks with submission counts */
  @Get('homework')
  async listHomework(
    @CurrentUser() user: AuthUser,
    @Query('classId') classId?: string,
  ) {
    const schoolId = this.requireSchool(user);
    return this.prisma.homework.findMany({
      where: { schoolId, ...(classId ? { classId } : {}) },
      include: {
        schoolClass: { select: { id: true, name: true } },
        subject: { select: { id: true, nameUzLatn: true } },
        submissions: { select: { id: true, status: true, score: true } },
      },
      orderBy: { dueDate: 'asc' },
    });
  }

  /** Create differentiated homework (by CLASS, TIER, or INDIVIDUAL) */
  @RequirePermission('homework:create')
  @Post('homework')
  async createHomework(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      classId: string;
      subjectId: string;
      title: string;
      description?: string;
      dueDate: string;
      targetMode?: 'CLASS' | 'TIER' | 'INDIVIDUAL';
      targetTier?: string;
      telegramReminder?: boolean;
    },
  ) {
    const schoolId = this.requireSchool(user);
    const hw = await this.prisma.homework.create({
      data: {
        schoolId,
        classId: body.classId,
        subjectId: body.subjectId,
        authorId: user.sub,
        title: body.title,
        description: body.description,
        dueDate: new Date(body.dueDate),
        targetMode: body.targetMode || 'CLASS',
        targetTier: body.targetTier,
        telegramReminder: body.telegramReminder ?? true,
      },
    });
    return hw;
  }

  /** List behavior notes & gamification points */
  @Get('notes')
  async listBehaviorNotes(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    return this.prisma.behaviorNote.findMany({
      where: { schoolId },
      include: {
        student: {
          include: {
            user: { select: { firstName: true, lastName: true } },
            schoolClass: { select: { name: true, gradeLevel: true } },
          },
        },
        author: { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  /** Add behavior note (+5/-3) and update student points/stars atomically */
  @RequirePermission('notes:create')
  @Post('notes')
  async createBehaviorNote(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      studentId: string;
      title: string;
      points: number;
      context?: string;
    },
  ) {
    const schoolId = this.requireSchool(user);
    const isPositive = body.points >= 0;

    return this.prisma.$transaction(async (tx) => {
      const note = await tx.behaviorNote.create({
        data: {
          schoolId,
          studentId: body.studentId,
          authorId: user.sub,
          title: body.title,
          points: body.points,
          isPositive,
          context: body.context || 'IN_CLASS',
        },
      });

      await tx.studentProfile.update({
        where: { id: body.studentId },
        data: {
          spendablePoints: { increment: body.points },
          lifetimePoints: { increment: body.points },
          ...(isPositive ? { totalStars: { increment: 1 } } : {}),
        },
      });

      return note;
    });
  }
}
