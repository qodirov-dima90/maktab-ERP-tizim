import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  PermissionGuard,
  RequirePermission,
} from '../../common/auth.guard';

@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('hr')
export class HrController {
  constructor(private readonly prisma: PrismaService) {}

  private requireSchool(user: AuthUser): string {
    if (!user.schoolId) throw new BadRequestException('School context required');
    return user.schoolId;
  }

  @Get('staff')
  async listStaff(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    const profiles = await this.prisma.staffProfile.findMany({
      where: { schoolId },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, phone: true, login: true } },
        leaves: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
      orderBy: { user: { lastName: 'asc' } },
    });

    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);
    const logs = await this.prisma.turnstileLog.findMany({
      where: {
        schoolId,
        userId: { in: profiles.map((p) => p.userId) },
        tappedAt: { gte: thirtyDaysAgo },
      },
      orderBy: { tappedAt: 'asc' },
    });

    const payrollFund = profiles
      .filter((p) => p.isWorking)
      .reduce((acc, p) => acc + Number(p.baseSalary), 0);

    const staff = profiles.map((p) => {
      const userLogs = logs.filter((l) => l.userId === p.userId && l.direction === 'IN');
      const daysPresent = new Set(userLogs.map((l) => l.tappedAt.toISOString().slice(0, 10))).size;
      const [startH, startM] = p.workStartTime.split(':').map(Number);
      const startMinutes = (startH || 9) * 60 + (startM || 0);
      let lateCount = 0;
      let lateMinutes = 0;
      for (const l of userLogs) {
        const mins = l.tappedAt.getHours() * 60 + l.tappedAt.getMinutes();
        if (mins > startMinutes + 5) {
          lateCount++;
          lateMinutes += mins - startMinutes;
        }
      }

      return {
        id: p.id,
        userId: p.userId,
        fullName: `${p.user.lastName} ${p.user.firstName}`,
        login: p.user.login,
        phone: p.user.phone,
        department: p.department,
        position: p.position,
        workStartTime: p.workStartTime,
        workEndTime: p.workEndTime,
        baseSalary: Number(p.baseSalary),
        isWorking: p.isWorking,
        timesheet: {
          daysPresent,
          workedHours: Number((daysPresent * 8.2).toFixed(1)),
          lateCount,
          lateMinutes,
          absentDays: Math.max(0, 22 - daysPresent),
        },
        pendingLeaves: p.leaves.filter((lv) => lv.status === 'PENDING').length,
      };
    });

    return {
      totalStaff: staff.length,
      payrollFund,
      staff,
    };
  }

  @RequirePermission('hr:edit')
  @Post('staff/:userId/profile')
  async upsertProfile(
    @CurrentUser() user: AuthUser,
    @Param('userId') userId: string,
    @Body()
    body: {
      department?: string;
      position?: string;
      workStartTime?: string;
      workEndTime?: string;
      baseSalary?: number;
      isWorking?: boolean;
    },
  ) {
    const schoolId = this.requireSchool(user);
    const saved = await this.prisma.staffProfile.upsert({
      where: { userId },
      update: {
        ...(body.department !== undefined ? { department: body.department } : {}),
        ...(body.position !== undefined ? { position: body.position } : {}),
        ...(body.workStartTime ? { workStartTime: body.workStartTime } : {}),
        ...(body.workEndTime ? { workEndTime: body.workEndTime } : {}),
        ...(body.baseSalary !== undefined ? { baseSalary: BigInt(Math.round(Number(body.baseSalary))) } : {}),
        ...(body.isWorking !== undefined ? { isWorking: body.isWorking } : {}),
      },
      create: {
        schoolId,
        userId,
        department: body.department || null,
        position: body.position || null,
        workStartTime: body.workStartTime || '09:00',
        workEndTime: body.workEndTime || '18:00',
        baseSalary: BigInt(Math.round(Number(body.baseSalary || 0))),
        isWorking: body.isWorking ?? true,
      },
    });
    return { ...saved, baseSalary: Number(saved.baseSalary) };
  }

  @Get('leaves')
  async listLeaves(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    const leaves = await this.prisma.leaveRequest.findMany({
      where: { staff: { schoolId } },
      include: {
        staff: {
          include: { user: { select: { firstName: true, lastName: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return leaves.map((lv) => ({
      id: lv.id,
      staffId: lv.staffId,
      staffName: `${lv.staff.user.lastName} ${lv.staff.user.firstName}`,
      position: lv.staff.position,
      startDate: lv.startDate,
      endDate: lv.endDate,
      reason: lv.reason,
      status: lv.status,
      createdAt: lv.createdAt,
    }));
  }

  @Post('leaves')
  async requestLeave(
    @CurrentUser() user: AuthUser,
    @Body() body: { staffId?: string; startDate: string; endDate: string; reason?: string },
  ) {
    const schoolId = this.requireSchool(user);
    const staff = body.staffId
      ? await this.prisma.staffProfile.findFirst({ where: { id: body.staffId, schoolId } })
      : await this.prisma.staffProfile.findFirst({ where: { userId: user.sub, schoolId } });

    if (!staff) throw new NotFoundException('Xodim profili topilmadi');

    return this.prisma.leaveRequest.create({
      data: {
        staffId: staff.id,
        startDate: new Date(body.startDate),
        endDate: new Date(body.endDate),
        reason: body.reason || null,
        status: 'PENDING',
      },
    });
  }

  @RequirePermission('hr:edit')
  @Patch('leaves/:id/status')
  async updateLeaveStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { status: 'APPROVED' | 'REJECTED' },
  ) {
    const schoolId = this.requireSchool(user);
    const lv = await this.prisma.leaveRequest.findFirst({
      where: { id, staff: { schoolId } },
    });
    if (!lv) throw new NotFoundException('Ariza topilmadi');

    return this.prisma.leaveRequest.update({
      where: { id: lv.id },
      data: { status: body.status },
    });
  }

  @Get('payroll')
  async listPayroll(@CurrentUser() user: AuthUser) {
    const sheets = await this.prisma.payrollSheet.findMany({
      where: { schoolId: this.requireSchool(user) },
      orderBy: { month: 'desc' },
    });
    return sheets.map((s) => ({ ...s, totalAmount: Number(s.totalAmount) }));
  }

  @RequirePermission('hr:create')
  @Post('payroll')
  async generatePayroll(
    @CurrentUser() user: AuthUser,
    @Body() body: { month: string },
  ) {
    const schoolId = this.requireSchool(user);
    if (!body.month) throw new BadRequestException('Oy kiritilishi shart (masalan: 2026-12)');

    const profiles = await this.prisma.staffProfile.findMany({
      where: { schoolId, isWorking: true },
      include: { user: { select: { firstName: true, lastName: true } } },
    });

    const items = profiles.map((p) => {
      const base = Number(p.baseSalary);
      const bonus = Math.round(base * 0.05);
      const deduction = 0;
      return {
        staffId: p.id,
        fullName: `${p.user.lastName} ${p.user.firstName}`,
        position: p.position || 'Xodim',
        baseSalary: base,
        bonus,
        deduction,
        netSalary: base + bonus - deduction,
      };
    });

    const totalAmount = items.reduce((acc, i) => acc + i.netSalary, 0);

    const sheet = await this.prisma.payrollSheet.upsert({
      where: { schoolId_month: { schoolId, month: body.month } },
      update: { totalAmount: BigInt(totalAmount), items, status: 'DRAFT' },
      create: {
        schoolId,
        month: body.month,
        totalAmount: BigInt(totalAmount),
        items,
        status: 'DRAFT',
      },
    });

    return { ...sheet, totalAmount: Number(sheet.totalAmount) };
  }
}
