import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AttendanceStatus, GradeWorkType } from '@maktab/db';
import { calculateUzbekSchoolMetrics, isJournalDateLocked } from '@maktab/shared';
import { PrismaService } from '../../common/prisma.service';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  PermissionGuard,
  RequirePermission,
} from '../../common/auth.guard';
import { TelegramService } from '../telegram/telegram.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('journal')
export class JournalController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly telegramService: TelegramService,
  ) {}

  private requireSchool(user: AuthUser): string {
    if (!user.schoolId) throw new BadRequestException('School context required');
    return user.schoolId;
  }

  /** Fetch daily lessons from timetable, auto-creating LessonInstance records when absent */
  @Get('lessons')
  async getDailyLessons(
    @CurrentUser() user: AuthUser,
    @Query('date') dateParam?: string,
  ) {
    const schoolId = this.requireSchool(user);
    const targetDate = dateParam ? new Date(`${dateParam}T00:00:00.000Z`) : new Date();
    targetDate.setUTCHours(0, 0, 0, 0);

    const jsDay = targetDate.getUTCDay(); // 0=Sun..6=Sat
    const dayOfWeek = jsDay === 0 ? 1 : jsDay;

    const slots = await this.prisma.timetableSlot.findMany({
      where: { schoolId, isActive: true, dayOfWeek },
      include: {
        schoolClass: { select: { id: true, name: true, gradeLevel: true } },
        subject: { select: { id: true, nameUzLatn: true } },
        teacher: { select: { id: true, firstName: true, lastName: true } },
        room: { select: { id: true, name: true } },
      },
      orderBy: [{ slotNumber: 'asc' }],
    });

    const results = [];
    for (const slot of slots) {
      let instance = await this.prisma.lessonInstance.findUnique({
        where: { timetableSlotId_date: { timetableSlotId: slot.id, date: targetDate } },
        include: { _count: { select: { attendances: true } } },
      });
      if (!instance) {
        instance = await this.prisma.lessonInstance.create({
          data: { schoolId, timetableSlotId: slot.id, date: targetDate },
          include: { _count: { select: { attendances: true } } },
        });
      }
      results.push({
        lessonInstanceId: instance.id,
        date: instance.date,
        isLocked: instance.isLocked,
        markedCount: instance._count.attendances,
        slot,
      });
    }
    return results;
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

  /** Upsert or clear (value: null) a gradebook cell with 00:00 lock, AuditLog, and Telegram notification */
  @RequirePermission('grades:create')
  @Post('grades/upsert')
  async upsertGradeCell(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      studentId: string;
      subjectId: string;
      date: string;
      value: number | null;
      workType?: GradeWorkType;
      comment?: string;
    },
  ) {
    const schoolId = this.requireSchool(user);
    const school = await this.prisma.school.findUnique({ where: { id: schoolId } });
    const workType = body.workType || GradeWorkType.CLASSWORK;

    const targetDate = new Date(body.date);
    const dayStart = new Date(targetDate);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);

    const locked = isJournalDateLocked(
      dayStart,
      school?.journalLockMidnight ?? true,
    );
    if (locked && !user.roles.includes('super_admin')) {
      throw new ForbiddenException("O'tgan kun jurnali 00:00 da qulflangan");
    }

    const existing = await this.prisma.grade.findFirst({
      where: {
        schoolId,
        studentId: body.studentId,
        subjectId: body.subjectId,
        workType,
        date: { gte: dayStart, lt: dayEnd },
      },
    });

    if (body.value === null || body.value === undefined) {
      if (existing) {
        await this.prisma.grade.delete({ where: { id: existing.id } });
        await this.prisma.auditLog.create({
          data: {
            schoolId,
            userId: user.sub,
            action: 'GRADE_CLEARED',
            entity: 'Grade',
            entityId: existing.id,
            oldValue: { value: existing.value, workType },
            newValue: { value: null },
          },
        });
      }
      return { cleared: true };
    }

    let saved;
    if (existing) {
      saved = await this.prisma.grade.update({
        where: { id: existing.id },
        data: { value: body.value, comment: body.comment, gradedById: user.sub },
      });
      await this.prisma.auditLog.create({
        data: {
          schoolId,
          userId: user.sub,
          action: 'GRADE_UPDATED',
          entity: 'Grade',
          entityId: saved.id,
          oldValue: { value: existing.value, workType },
          newValue: { value: saved.value, workType },
        },
      });
    } else {
      saved = await this.prisma.grade.create({
        data: {
          schoolId,
          studentId: body.studentId,
          subjectId: body.subjectId,
          workType,
          value: body.value,
          date: dayStart,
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
          entityId: saved.id,
          newValue: { value: saved.value, workType, studentId: saved.studentId },
        },
      });
    }

    // Dispatch Telegram notification if parent has linked Telegram
    const student = await this.prisma.studentProfile.findUnique({
      where: { id: body.studentId },
      include: {
        user: { select: { firstName: true, lastName: true } },
        parents: { include: { parent: { select: { telegramId: true } } } },
      },
    });
    const subject = await this.prisma.subject.findUnique({
      where: { id: body.subjectId },
      select: { nameUzLatn: true },
    });

    for (const pl of student?.parents ?? []) {
      if (pl.parent.telegramId) {
        await this.telegramService.sendNotification(
          pl.parent.telegramId,
          `<b>Yangi baho:</b> ${student?.user.firstName} ${student?.user.lastName}\nFan: ${subject?.nameUzLatn ?? ''}\nBaho: <b>${saved.value}</b>`,
        );
      }
    }

    return saved;
  }

  /** Report card & Uzbek O'TM / Bilim sifati analytics */
  @Get('report-card')
  async getReportCard(
    @CurrentUser() user: AuthUser,
    @Query('classId') classId?: string,
    @Query('studentId') studentId?: string,
  ) {
    const schoolId = this.requireSchool(user);
    const students = await this.prisma.studentProfile.findMany({
      where: {
        schoolId,
        ...(classId ? { classId } : {}),
        ...(studentId ? { id: studentId } : {}),
      },
      include: {
        user: { select: { firstName: true, lastName: true } },
        schoolClass: { select: { id: true, name: true } },
        grades: { select: { subjectId: true, value: true } },
        attendanceRecords: { select: { status: true } },
      },
      orderBy: { user: { lastName: 'asc' } },
    });

    const subjects = await this.prisma.subject.findMany({
      where: { schoolId },
      select: { id: true, nameUzLatn: true },
      orderBy: { nameUzLatn: 'asc' },
    });

    const rows = students.map((st) => {
      const bySubject: Record<string, number | null> = {};
      for (const subj of subjects) {
        const vals = st.grades.filter((g) => g.subjectId === subj.id).map((g) => g.value);
        bySubject[subj.id] = vals.length
          ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2))
          : null;
      }

      const metrics = calculateUzbekSchoolMetrics(st.grades.map((g) => g.value));
      const totalAtt = st.attendanceRecords.length;
      const presentOrLate = st.attendanceRecords.filter(
        (a) => a.status === AttendanceStatus.PRESENT || a.status === AttendanceStatus.LATE,
      ).length;
      const missedCount = st.attendanceRecords.filter(
        (a) => a.status === AttendanceStatus.ABSENT || a.status === AttendanceStatus.EXCUSED,
      ).length;

      return {
        studentId: st.id,
        fullName: `${st.user.lastName} ${st.user.firstName}`,
        className: st.schoolClass?.name ?? '',
        subjectAverages: bySubject,
        average: metrics.average,
        qualityPercent: metrics.qualityPercent,
        otmPercent: metrics.otmPercent,
        attendancePercent: totalAtt ? Number(((presentOrLate / totalAtt) * 100).toFixed(1)) : 100,
        missedCount,
      };
    });

    // Rank by average descending
    const sorted = [...rows].sort((a, b) => b.average - a.average);
    const rankedRows = rows.map((r) => ({
      ...r,
      rank: sorted.findIndex((s) => s.studentId === r.studentId) + 1,
    }));

    const subjectSummary = subjects.map((subj) => {
      const vals = students.flatMap((st) =>
        st.grades.filter((g) => g.subjectId === subj.id).map((g) => g.value),
      );
      return {
        subjectId: subj.id,
        name: subj.nameUzLatn,
        ...calculateUzbekSchoolMetrics(vals),
      };
    });

    const overallMetrics = calculateUzbekSchoolMetrics(
      students.flatMap((st) => st.grades.map((g) => g.value)),
    );

    return {
      subjects,
      rows: rankedRows,
      subjectSummary,
      overall: overallMetrics,
    };
  }

  /** Kids Mode screen (0-4 grades): strictly positive notes, stars, badges & certificates */
  @Get('kids-screen')
  async getKidsScreen(
    @CurrentUser() user: AuthUser,
    @Query('studentId') studentId?: string,
  ) {
    const schoolId = this.requireSchool(user);
    const student = studentId
      ? await this.prisma.studentProfile.findFirst({
          where: { id: studentId, schoolId },
          include: {
            user: { select: { firstName: true, lastName: true } },
            schoolClass: { select: { name: true, gradeLevel: true } },
          },
        })
      : await this.prisma.studentProfile.findFirst({
          where: { schoolId, schoolClass: { gradeLevel: { lte: 4 } } },
          include: {
            user: { select: { firstName: true, lastName: true } },
            schoolClass: { select: { name: true, gradeLevel: true } },
          },
        });

    if (!student) throw new NotFoundException("O'quvchi topilmadi");

    const [positiveNotes, certificates] = await Promise.all([
      this.prisma.behaviorNote.findMany({
        where: { schoolId, studentId: student.id, isPositive: true },
        include: { author: { select: { firstName: true, lastName: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.certificate.findMany({
        where: { schoolId, studentId: student.id },
        orderBy: { issuedAt: 'desc' },
      }),
    ]);

    const totalStars = student.totalStars;
    const badgeCount = Math.floor(totalStars / 5);
    const nextBadgeStarsRemaining = 5 - (totalStars % 5);

    const allBadges = [
      'Kitobxon',
      "Yaxshi do'st",
      'Rassom',
      '10 ta yulduz',
      'Bir oy kechikmadi',
      'Hisob ustasi',
    ];

    return {
      student: {
        id: student.id,
        fullName: `${student.user.lastName} ${student.user.firstName}`,
        className: student.schoolClass?.name ?? '',
      },
      totalStars,
      nextBadgeStarsRemaining,
      badgesUnlocked: allBadges.slice(0, Math.min(allBadges.length, Math.max(1, badgeCount + 1))),
      positiveNotes,
      certificates,
    };
  }

  /** Gift shop listing */
  @Get('gifts')
  async listGifts(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    return this.prisma.gift.findMany({
      where: { schoolId },
      orderBy: { pointsCost: 'asc' },
    });
  }

  /** Redeem gift atomically: reduces spendablePoints and stock, preserves lifetimePoints */
  @Post('gifts/:id/redeem')
  async redeemGift(
    @CurrentUser() user: AuthUser,
    @Param('id') giftId: string,
    @Body() body: { studentId?: string },
  ) {
    const schoolId = this.requireSchool(user);
    return this.prisma.$transaction(async (tx) => {
      const gift = await tx.gift.findFirst({ where: { id: giftId, schoolId } });
      if (!gift) throw new NotFoundException("Sovg'a topilmadi");
      if (gift.stock <= 0) throw new BadRequestException("Sovg'a tugagan");

      const student = body.studentId
        ? await tx.studentProfile.findFirst({ where: { id: body.studentId, schoolId } })
        : await tx.studentProfile.findFirst({ where: { userId: user.sub, schoolId } });

      if (!student) throw new NotFoundException("O'quvchi topilmadi");
      if (student.spendablePoints < gift.pointsCost) {
        throw new BadRequestException('Ball yetarli emas');
      }

      const redemption = await tx.giftRedemption.create({
        data: {
          giftId: gift.id,
          studentId: student.id,
          pointsUsed: gift.pointsCost,
          status: 'REQUESTED',
        },
      });

      const updatedStudent = await tx.studentProfile.update({
        where: { id: student.id },
        data: { spendablePoints: { decrement: gift.pointsCost } },
        select: { spendablePoints: true, lifetimePoints: true },
      });

      const updatedGift = await tx.gift.update({
        where: { id: gift.id },
        data: { stock: { decrement: 1 } },
        select: { id: true, name: true, stock: true },
      });

      return { redemption, student: updatedStudent, gift: updatedGift };
    });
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
    return this.prisma.homework.create({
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
