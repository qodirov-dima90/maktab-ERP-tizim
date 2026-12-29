import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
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
@Controller('finance')
export class FinanceController {
  constructor(private readonly prisma: PrismaService) {}

  private requireSchool(user: AuthUser): string {
    if (!user.schoolId) throw new BadRequestException('School context required');
    return user.schoolId;
  }

  @Get('summary')
  async getSummary(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    const [invoices, payments, expenses] = await Promise.all([
      this.prisma.invoice.findMany({
        where: { schoolId, status: { not: 'CANCELLED' } },
        include: {
          student: {
            include: {
              user: { select: { firstName: true, lastName: true } },
              schoolClass: { select: { name: true } },
            },
          },
        },
      }),
      this.prisma.payment.findMany({
        where: { invoice: { schoolId } },
        select: { amount: true, method: true },
      }),
      this.prisma.expense.findMany({ where: { schoolId } }),
    ]);

    const totalBilled = invoices.reduce((acc, inv) => acc + Number(inv.amount), 0);
    const totalCollected = invoices.reduce((acc, inv) => acc + Number(inv.paidAmount), 0);
    const now = new Date();

    let totalDebt = 0;
    let overdueDebt = 0;
    const debtByClassMap = new Map<string, number>();
    const debtors: Array<{
      invoiceId: string;
      studentName: string;
      className: string;
      month: string;
      remaining: number;
      status: string;
    }> = [];

    for (const inv of invoices) {
      const remaining = Math.max(0, Number(inv.amount) - Number(inv.paidAmount));
      if (remaining > 0) {
        totalDebt += remaining;
        if (inv.status === 'OVERDUE' || inv.dueDate < now) {
          overdueDebt += remaining;
        }
        const clsName = inv.student.schoolClass?.name ?? 'Sinf yo\'q';
        debtByClassMap.set(clsName, (debtByClassMap.get(clsName) ?? 0) + remaining);
        debtors.push({
          invoiceId: inv.id,
          studentName: `${inv.student.user.lastName} ${inv.student.user.firstName}`,
          className: clsName,
          month: inv.month,
          remaining,
          status: inv.status,
        });
      }
    }

    const totalExpenses = expenses.reduce((acc, ex) => acc + Number(ex.amount), 0);
    const byMethod: Record<string, number> = {};
    for (const p of payments) {
      byMethod[p.method] = (byMethod[p.method] ?? 0) + Number(p.amount);
    }

    return {
      totalBilled,
      totalCollected,
      totalDebt,
      overdueDebt,
      totalExpenses,
      netResult: totalCollected - totalExpenses,
      debtorsCount: debtors.length,
      byMethod,
      debtByClass: Array.from(debtByClassMap.entries()).map(([className, amount]) => ({
        className,
        amount,
      })),
      debtors: debtors.sort((a, b) => b.remaining - a.remaining),
    };
  }

  @Get('plans')
  async listPlans(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    const plans = await this.prisma.paymentPlan.findMany({ where: { schoolId } });
    return plans.map((p) => ({ ...p, monthlyAmount: Number(p.monthlyAmount) }));
  }

  @RequirePermission('finance:create')
  @Post('plans')
  async createPlan(
    @CurrentUser() user: AuthUser,
    @Body() body: { name: string; monthlyAmount: number },
  ) {
    const schoolId = this.requireSchool(user);
    const plan = await this.prisma.paymentPlan.create({
      data: {
        schoolId,
        name: body.name.trim(),
        monthlyAmount: BigInt(Math.round(Number(body.monthlyAmount))),
      },
    });
    return { ...plan, monthlyAmount: Number(plan.monthlyAmount) };
  }

  @Get('discounts')
  listDiscounts(@CurrentUser() user: AuthUser) {
    return this.prisma.discount.findMany({ where: { schoolId: this.requireSchool(user) } });
  }

  @RequirePermission('finance:create')
  @Post('discounts')
  createDiscount(
    @CurrentUser() user: AuthUser,
    @Body() body: { name: string; percent: number },
  ) {
    return this.prisma.discount.create({
      data: { schoolId: this.requireSchool(user), name: body.name.trim(), percent: Number(body.percent) },
    });
  }

  @Get('expenses')
  async listExpenses(@CurrentUser() user: AuthUser) {
    const rows = await this.prisma.expense.findMany({
      where: { schoolId: this.requireSchool(user) },
      orderBy: { spentAt: 'desc' },
    });
    return rows.map((e) => ({ ...e, amount: Number(e.amount) }));
  }

  @RequirePermission('finance:create')
  @Post('expenses')
  async createExpense(
    @CurrentUser() user: AuthUser,
    @Body() body: { category: string; title: string; amount: number; spentAt?: string },
  ) {
    const ex = await this.prisma.expense.create({
      data: {
        schoolId: this.requireSchool(user),
        category: body.category || 'OTHER',
        title: body.title.trim(),
        amount: BigInt(Math.round(Number(body.amount))),
        spentAt: body.spentAt ? new Date(body.spentAt) : new Date(),
      },
    });
    return { ...ex, amount: Number(ex.amount) };
  }

  @Get('invoices')
  async listInvoices(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
    @Query('classId') classId?: string,
  ) {
    const schoolId = this.requireSchool(user);
    const invoices = await this.prisma.invoice.findMany({
      where: {
        schoolId,
        ...(status ? { status } : {}),
        ...(classId ? { student: { classId } } : {}),
      },
      include: {
        student: {
          include: {
            user: { select: { firstName: true, lastName: true } },
            schoolClass: { select: { id: true, name: true } },
          },
        },
        payments: { orderBy: { paidAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return invoices.map((inv) => ({
      id: inv.id,
      studentId: inv.studentId,
      studentName: `${inv.student.user.lastName} ${inv.student.user.firstName}`,
      className: inv.student.schoolClass?.name ?? '',
      month: inv.month,
      amount: Number(inv.amount),
      paidAmount: Number(inv.paidAmount),
      remaining: Math.max(0, Number(inv.amount) - Number(inv.paidAmount)),
      status: inv.status,
      dueDate: inv.dueDate,
      payments: inv.payments.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        method: p.method,
        externalRef: p.externalRef,
        paidAt: p.paidAt,
      })),
    }));
  }

  @RequirePermission('finance:create')
  @Post('invoices')
  async createInvoice(
    @CurrentUser() user: AuthUser,
    @Body() body: { studentId: string; month: string; amount: number; dueDate?: string },
  ) {
    const schoolId = this.requireSchool(user);
    const inv = await this.prisma.invoice.create({
      data: {
        schoolId,
        studentId: body.studentId,
        month: body.month,
        amount: BigInt(Math.round(Number(body.amount))),
        paidAmount: BigInt(0),
        status: 'UNPAID',
        dueDate: body.dueDate ? new Date(body.dueDate) : new Date(Date.now() + 10 * 86400000),
      },
    });
    return { ...inv, amount: Number(inv.amount), paidAmount: Number(inv.paidAmount) };
  }

  @RequirePermission('finance:create')
  @Post('invoices/generate-monthly')
  async generateMonthly(
    @CurrentUser() user: AuthUser,
    @Body() body: { month: string; amount: number },
  ) {
    const schoolId = this.requireSchool(user);
    if (!body.month || !body.amount) {
      throw new BadRequestException('Oy va summa majburiy');
    }

    const students = await this.prisma.studentProfile.findMany({
      where: { schoolId, status: { in: ['STUDYING', 'DEMO'] } },
      select: { id: true },
    });

    const existing = await this.prisma.invoice.findMany({
      where: { schoolId, month: body.month },
      select: { studentId: true },
    });
    const existingSet = new Set(existing.map((e) => e.studentId));
    const missing = students.filter((s) => !existingSet.has(s.id));

    const dueDate = new Date(Date.now() + 10 * 86400000);
    if (missing.length > 0) {
      await this.prisma.invoice.createMany({
        data: missing.map((s) => ({
          schoolId,
          studentId: s.id,
          month: body.month,
          amount: BigInt(Math.round(Number(body.amount))),
          paidAmount: BigInt(0),
          status: 'UNPAID',
          dueDate,
        })),
      });
    }

    await this.prisma.auditLog.create({
      data: {
        schoolId,
        userId: user.sub,
        action: 'MONTHLY_INVOICES_GENERATED',
        entity: 'Invoice',
        newValue: { month: body.month, created: missing.length, amount: Number(body.amount) },
      },
    });

    return { month: body.month, createdCount: missing.length, skippedExisting: existingSet.size };
  }

  @RequirePermission('finance:edit')
  @Post('invoices/:id/pay')
  async payInvoice(
    @CurrentUser() user: AuthUser,
    @Param('id') invoiceId: string,
    @Body() body: { amount: number; method: string; externalRef?: string },
  ) {
    const schoolId = this.requireSchool(user);
    const payAmt = Math.round(Number(body.amount));
    if (payAmt <= 0) throw new BadRequestException("To'lov summasi musbat bo'lishi kerak");

    return this.prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.findFirst({ where: { id: invoiceId, schoolId } });
      if (!inv) throw new NotFoundException('Faktura topilmadi');

      const payment = await tx.payment.create({
        data: {
          invoiceId: inv.id,
          amount: BigInt(payAmt),
          method: body.method || 'CASH',
          externalRef: body.externalRef || null,
        },
      });

      const newPaid = Number(inv.paidAmount) + payAmt;
      const total = Number(inv.amount);
      const status = newPaid >= total ? 'PAID' : 'PARTIAL';

      const updated = await tx.invoice.update({
        where: { id: inv.id },
        data: { paidAmount: BigInt(newPaid), status },
      });

      await tx.auditLog.create({
        data: {
          schoolId,
          userId: user.sub,
          action: 'INVOICE_PAID',
          entity: 'Invoice',
          entityId: inv.id,
          newValue: { amount: payAmt, method: payment.method, status },
        },
      });

      return {
        invoice: {
          id: updated.id,
          amount: Number(updated.amount),
          paidAmount: Number(updated.paidAmount),
          status: updated.status,
        },
        payment: {
          id: payment.id,
          amount: Number(payment.amount),
          method: payment.method,
          paidAt: payment.paidAt,
        },
      };
    });
  }
}
