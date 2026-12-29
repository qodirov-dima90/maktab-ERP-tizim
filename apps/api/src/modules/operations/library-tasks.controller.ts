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
@Controller()
export class LibraryTasksController {
  constructor(private readonly prisma: PrismaService) {}

  private requireSchool(user: AuthUser): string {
    if (!user.schoolId) throw new BadRequestException('School context required');
    return user.schoolId;
  }

  @Get('library/books')
  async listBooks(@CurrentUser() user: AuthUser) {
    const books = await this.prisma.libraryBook.findMany({
      where: { schoolId: this.requireSchool(user) },
      include: {
        loans: { where: { returnedAt: null }, select: { id: true } },
      },
      orderBy: { title: 'asc' },
    });
    return books.map((b) => ({
      id: b.id,
      title: b.title,
      author: b.author,
      isbn: b.isbn,
      copies: b.copies,
      available: Math.max(0, b.copies - b.loans.length),
    }));
  }

  @RequirePermission('library:create')
  @Post('library/books')
  createBook(
    @CurrentUser() user: AuthUser,
    @Body() body: { title: string; author?: string; isbn?: string; copies?: number },
  ) {
    return this.prisma.libraryBook.create({
      data: {
        schoolId: this.requireSchool(user),
        title: body.title.trim(),
        author: body.author?.trim() || null,
        isbn: body.isbn?.trim() || null,
        copies: Number(body.copies || 1),
      },
    });
  }

  @Get('library/loans')
  listLoans(@CurrentUser() user: AuthUser) {
    return this.prisma.libraryLoan.findMany({
      where: { book: { schoolId: this.requireSchool(user) } },
      include: {
        book: { select: { id: true, title: true } },
        student: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: { borrowedAt: 'desc' },
    });
  }

  @RequirePermission('library:create')
  @Post('library/loans')
  async issueLoan(
    @CurrentUser() user: AuthUser,
    @Body() body: { bookId: string; studentId: string; dueAt?: string },
  ) {
    const schoolId = this.requireSchool(user);
    const book = await this.prisma.libraryBook.findFirst({
      where: { id: body.bookId, schoolId },
      include: { loans: { where: { returnedAt: null } } },
    });
    if (!book) throw new NotFoundException('Kitob topilmadi');
    if (book.loans.length >= book.copies) {
      throw new BadRequestException("Barcha nusxalar o'quvchilarda");
    }

    return this.prisma.libraryLoan.create({
      data: {
        bookId: book.id,
        studentId: body.studentId,
        dueAt: body.dueAt ? new Date(body.dueAt) : new Date(Date.now() + 14 * 86400000),
      },
    });
  }

  @Post('library/loans/:id/return')
  async returnLoan(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const schoolId = this.requireSchool(user);
    const loan = await this.prisma.libraryLoan.findFirst({
      where: { id, book: { schoolId } },
    });
    if (!loan) throw new NotFoundException('Qarz yozuvi topilmadi');
    return this.prisma.libraryLoan.update({
      where: { id: loan.id },
      data: { returnedAt: new Date() },
    });
  }

  @Get('tasks')
  async listTasks(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    const tasks = await this.prisma.staffTask.findMany({
      where: { schoolId },
      include: {
        assignee: { select: { id: true, firstName: true, lastName: true } },
        creator: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: { dueDate: 'asc' },
    });

    const byAssignee = new Map<string, { name: string; total: number; done: number }>();
    for (const t of tasks) {
      const name = `${t.assignee.lastName} ${t.assignee.firstName}`;
      const cur = byAssignee.get(t.assigneeId) ?? { name, total: 0, done: 0 };
      cur.total += 1;
      if (t.status === 'DONE') cur.done += 1;
      byAssignee.set(t.assigneeId, cur);
    }

    return {
      summary: {
        inProgress: tasks.filter((t) => t.status === 'IN_PROGRESS').length,
        overdue: tasks.filter((t) => t.status === 'OVERDUE').length,
        done: tasks.filter((t) => t.status === 'DONE').length,
      },
      assignees: Array.from(byAssignee.values()),
      tasks,
    };
  }

  @Post('tasks')
  createTask(
    @CurrentUser() user: AuthUser,
    @Body() body: { title: string; assigneeId: string; dueDate: string },
  ) {
    return this.prisma.staffTask.create({
      data: {
        schoolId: this.requireSchool(user),
        title: body.title.trim(),
        assigneeId: body.assigneeId,
        creatorId: user.sub,
        dueDate: new Date(body.dueDate),
        status: 'IN_PROGRESS',
      },
    });
  }

  @Patch('tasks/:id/status')
  async updateTaskStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { status: 'IN_PROGRESS' | 'DONE' | 'OVERDUE' },
  ) {
    const schoolId = this.requireSchool(user);
    const task = await this.prisma.staffTask.findFirst({ where: { id, schoolId } });
    if (!task) throw new NotFoundException('Vazifa topilmadi');
    return this.prisma.staffTask.update({
      where: { id: task.id },
      data: { status: body.status },
    });
  }
}
