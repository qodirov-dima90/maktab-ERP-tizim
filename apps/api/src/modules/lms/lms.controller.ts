import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { GradeWorkType } from '@maktab/db';
import { PrismaService } from '../../common/prisma.service';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  PermissionGuard,
  RequirePermission,
} from '../../common/auth.guard';

interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('lms')
export class LmsController {
  constructor(private readonly prisma: PrismaService) {}

  private requireSchool(user: AuthUser): string {
    if (!user.schoolId) throw new BadRequestException('School context required');
    return user.schoolId;
  }

  @Get('courses')
  async listCourses(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    return this.prisma.lmsCourse.findMany({
      where: { schoolId },
      include: {
        schoolClass: { select: { id: true, name: true } },
        subject: { select: { id: true, nameUzLatn: true } },
        materials: {
          orderBy: { sortOrder: 'asc' },
          include: { _count: { select: { quizAttempts: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @RequirePermission('lms:create')
  @Post('courses')
  async createCourse(
    @CurrentUser() user: AuthUser,
    @Body() body: { classId: string; subjectId: string; title: string; description?: string },
  ) {
    const schoolId = this.requireSchool(user);
    return this.prisma.lmsCourse.create({
      data: {
        schoolId,
        classId: body.classId,
        subjectId: body.subjectId,
        title: body.title.trim(),
        description: body.description?.trim() || null,
      },
    });
  }

  @RequirePermission('lms:create')
  @Post('courses/:id/materials')
  async addMaterial(
    @CurrentUser() user: AuthUser,
    @Param('id') courseId: string,
    @Body() body: { title: string; type: 'VIDEO' | 'PDF' | 'LINK' | 'QUIZ'; content?: string; fileUrl?: string },
  ) {
    const schoolId = this.requireSchool(user);
    const course = await this.prisma.lmsCourse.findFirst({ where: { id: courseId, schoolId } });
    if (!course) throw new NotFoundException('Kurs topilmadi');

    const count = await this.prisma.lmsMaterial.count({ where: { courseId: course.id } });
    return this.prisma.lmsMaterial.create({
      data: {
        courseId: course.id,
        title: body.title.trim(),
        type: body.type,
        content: body.content || null,
        fileUrl: body.fileUrl || null,
        sortOrder: count + 1,
      },
    });
  }

  @Post('quizzes/:materialId/submit')
  async submitQuiz(
    @CurrentUser() user: AuthUser,
    @Param('materialId') materialId: string,
    @Body() body: { answers: Record<string, number>; studentId?: string; recordGrade?: boolean },
  ) {
    const schoolId = this.requireSchool(user);
    const material = await this.prisma.lmsMaterial.findFirst({
      where: { id: materialId, course: { schoolId } },
      include: { course: true },
    });
    if (!material || material.type !== 'QUIZ') {
      throw new NotFoundException('Test materiali topilmadi');
    }

    let questions: QuizQuestion[] = [];
    try {
      questions = JSON.parse(material.content || '[]') as QuizQuestion[];
    } catch {
      throw new BadRequestException("Test savollari noto'g'ri formatda");
    }

    let score = 0;
    const maxScore = questions.length;
    const results = questions.map((q) => {
      const selected = body.answers?.[q.id];
      const isCorrect = selected === q.correctIndex;
      if (isCorrect) score += 1;
      return { id: q.id, selected, correctIndex: q.correctIndex, isCorrect };
    });

    const percent = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
    const fivePointGrade = percent >= 86 ? 5 : percent >= 71 ? 4 : percent >= 55 ? 3 : 2;

    const student = body.studentId
      ? await this.prisma.studentProfile.findFirst({ where: { id: body.studentId, schoolId } })
      : (await this.prisma.studentProfile.findFirst({ where: { userId: user.sub, schoolId } })) ??
        (await this.prisma.studentProfile.findFirst({ where: { schoolId } }));

    if (student) {
      await this.prisma.lmsQuizAttempt.create({
        data: {
          schoolId,
          materialId: material.id,
          studentId: student.id,
          score,
          maxScore,
          answers: body.answers ?? {},
        },
      });

      if (body.recordGrade) {
        await this.prisma.grade.create({
          data: {
            schoolId,
            studentId: student.id,
            subjectId: material.course.subjectId,
            workType: GradeWorkType.INDEPENDENT,
            value: fivePointGrade,
            comment: `LMS Test: ${material.title} (${percent}%)`,
            gradedById: user.sub,
          },
        });
      }
    }

    return { score, maxScore, percent, fivePointGrade, results };
  }
}
