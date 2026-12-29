import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../../common/auth.guard';

@Controller('schools')
export class SchoolsController {
  constructor(private readonly prisma: PrismaService) {}

  /** Public tenant branding lookup by subdomain slug (e.g. novator.maktab.uz -> "novator") */
  @Get('public/:slug')
  async getPublicBranding(@Param('slug') slug: string) {
    return this.prisma.school.findUnique({
      where: { slug },
      select: {
        id: true,
        slug: true,
        name: true,
        logoUrl: true,
        primaryColor: true,
        accentColor: true,
        defaultLocale: true,
        gradingSystem: true,
      },
    });
  }

  /** Platform Super-Admin: list all schools */
  @UseGuards(JwtAuthGuard)
  @Get()
  async listSchools(@CurrentUser() user: AuthUser) {
    if (!user.isPlatformAdmin) {
      throw new ForbiddenException('Platform Super-Admin only');
    }
    return this.prisma.school.findMany({
      include: { _count: { select: { users: true, branches: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Platform Super-Admin: onboard a new school tenant */
  @UseGuards(JwtAuthGuard)
  @Post()
  async createSchool(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      slug: string;
      name: string;
      primaryColor?: string;
      defaultLocale?: string;
    },
  ) {
    if (!user.isPlatformAdmin) {
      throw new ForbiddenException('Platform Super-Admin only');
    }
    return this.prisma.school.create({
      data: {
        slug: body.slug.toLowerCase().trim(),
        name: body.name,
        primaryColor: body.primaryColor || '#1D4ED8',
        defaultLocale: body.defaultLocale || 'uz-Latn',
      },
    });
  }
}
