import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AttendanceStatus } from '@maktab/db';
import { PrismaService } from '../../common/prisma.service';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  PermissionGuard,
  RequirePermission,
} from '../../common/auth.guard';
import { TelegramService } from '../telegram/telegram.service';

@Controller('turnstile')
export class TurnstileController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly telegramService: TelegramService,
  ) {}

  private requireSchool(user: AuthUser): string {
    if (!user.schoolId) throw new BadRequestException('School context required');
    return user.schoolId;
  }

  /** Cross-check today's turnstile logs vs lesson attendance to detect "NOT_IN_CLASS" alerts */
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Get('today')
  async getTodayStatus(
    @CurrentUser() user: AuthUser,
    @Query('date') dateParam?: string,
    @Query('classId') classId?: string,
    @Query('status') statusFilter?: string,
  ) {
    const schoolId = this.requireSchool(user);
    const dayStart = dateParam ? new Date(`${dateParam}T00:00:00.000Z`) : new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

    const [students, logs, attendances] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where: { schoolId, status: 'STUDYING', ...(classId ? { classId } : {}) },
        include: {
          user: { select: { id: true, firstName: true, lastName: true, phone: true } },
          schoolClass: { select: { id: true, name: true } },
        },
        orderBy: { user: { lastName: 'asc' } },
      }),
      this.prisma.turnstileLog.findMany({
        where: { schoolId, tappedAt: { gte: dayStart, lt: dayEnd } },
        orderBy: { tappedAt: 'asc' },
      }),
      this.prisma.attendance.findMany({
        where: { schoolId, markedAt: { gte: dayStart, lt: dayEnd } },
      }),
    ]);

    const allRows = students.map((st) => {
      const stLogs = logs.filter((l) => l.userId === st.userId);
      const firstIn = stLogs.find((l) => l.direction === 'IN');
      const lastLog = stLogs[stLogs.length - 1];
      const hasAbsent = attendances.some(
        (a) => a.studentId === st.id && a.status === AttendanceStatus.ABSENT,
      );

      let status: 'NOT_IN_CLASS' | 'IN_SCHOOL' | 'NOT_ENTERED' | 'EXITED' = 'NOT_ENTERED';
      if (!firstIn) status = 'NOT_ENTERED';
      else if (lastLog?.direction === 'OUT') status = 'EXITED';
      else if (hasAbsent) status = 'NOT_IN_CLASS';
      else status = 'IN_SCHOOL';

      return {
        studentId: st.id,
        userId: st.userId,
        fullName: `${st.user.lastName} ${st.user.firstName}`,
        className: st.schoolClass?.name ?? '',
        status,
        arrivedAt: firstIn ? firstIn.tappedAt : null,
        lastDirection: lastLog?.direction ?? null,
      };
    });

    const summary = {
      all: allRows.length,
      notInClass: allRows.filter((r) => r.status === 'NOT_IN_CLASS').length,
      inSchool: allRows.filter((r) => r.status === 'IN_SCHOOL').length,
      notEntered: allRows.filter((r) => r.status === 'NOT_ENTERED').length,
      exited: allRows.filter((r) => r.status === 'EXITED').length,
    };

    const filtered =
      statusFilter && statusFilter !== 'ALL'
        ? allRows.filter((r) => r.status === statusFilter)
        : allRows;

    return { date: dayStart.toISOString().slice(0, 10), summary, students: filtered };
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Get('devices')
  listDevices(@CurrentUser() user: AuthUser) {
    return this.prisma.turnstileDevice.findMany({
      where: { schoolId: this.requireSchool(user) },
      include: { branch: { select: { id: true, name: true } } },
    });
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('turnstile:create')
  @Post('devices')
  createDevice(
    @CurrentUser() user: AuthUser,
    @Body() body: { branchId: string; name: string; vendor: string; ipAddress?: string },
  ) {
    return this.prisma.turnstileDevice.create({
      data: {
        schoolId: this.requireSchool(user),
        branchId: body.branchId,
        name: body.name.trim(),
        vendor: body.vendor || 'HIKVISION',
        ipAddress: body.ipAddress || null,
        isOnline: true,
        lastPingAt: new Date(),
      },
    });
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Get('cards')
  listCards(@CurrentUser() user: AuthUser) {
    return this.prisma.turnstileCard.findMany({
      where: { schoolId: this.requireSchool(user) },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, login: true } },
      },
    });
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('turnstile:create')
  @Post('cards')
  createCard(
    @CurrentUser() user: AuthUser,
    @Body() body: { userId: string; cardUid: string },
  ) {
    return this.prisma.turnstileCard.upsert({
      where: { cardUid: body.cardUid.trim() },
      update: { userId: body.userId, isActive: true },
      create: {
        schoolId: this.requireSchool(user),
        userId: body.userId,
        cardUid: body.cardUid.trim(),
        isActive: true,
      },
    });
  }

  /** Edge Agent / Simulator ingest endpoint for RFID / FaceID card taps */
  @Post('ingest')
  async ingestTap(
    @Body() body: { cardUid: string; direction: 'IN' | 'OUT'; tappedAt?: string },
  ) {
    const card = await this.prisma.turnstileCard.findUnique({
      where: { cardUid: body.cardUid?.trim() },
      include: {
        user: {
          include: {
            studentProfile: {
              include: { parents: { include: { parent: { select: { telegramId: true } } } } },
            },
          },
        },
      },
    });

    if (!card || !card.isActive) {
      throw new NotFoundException('Karta topilmadi yoki faol emas');
    }

    const log = await this.prisma.turnstileLog.create({
      data: {
        schoolId: card.schoolId,
        userId: card.userId,
        direction: body.direction === 'OUT' ? 'OUT' : 'IN',
        tappedAt: body.tappedAt ? new Date(body.tappedAt) : new Date(),
      },
    });

    const timeStr = log.tappedAt.toTimeString().slice(0, 5);
    const label = log.direction === 'IN' ? 'maktabga kirdi' : 'maktabdan chiqdi';
    for (const pl of card.user.studentProfile?.parents ?? []) {
      if (pl.parent.telegramId) {
        await this.telegramService.sendNotification(
          pl.parent.telegramId,
          `<b>Turniket:</b> ${card.user.firstName} ${card.user.lastName} soat <b>${timeStr}</b> da ${label}.`,
        );
      }
    }

    return { accepted: true, user: `${card.user.lastName} ${card.user.firstName}`, log };
  }
}
