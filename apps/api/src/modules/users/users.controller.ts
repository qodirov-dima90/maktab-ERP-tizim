import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserStatus } from '@maktab/db';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  PermissionGuard,
  RequirePermission,
} from '../../common/auth.guard';
import { UsersService } from './users.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  private requireSchool(user: AuthUser): string {
    if (!user.schoolId) throw new BadRequestException('School context required');
    return user.schoolId;
  }

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('role') role?: string,
    @Query('classId') classId?: string,
    @Query('search') search?: string,
  ) {
    return this.usersService.listUsers(this.requireSchool(user), {
      role,
      classId,
      search,
    });
  }

  @RequirePermission('users:create')
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      firstName: string;
      lastName: string;
      middleName?: string;
      phone?: string;
      email?: string;
      login?: string;
      roleSlugs?: string[];
      classId?: string;
      studentCode?: string;
      isDemo?: boolean;
      department?: string;
      position?: string;
    },
  ) {
    return this.usersService.createUser(this.requireSchool(user), user.sub, body);
  }

  @RequirePermission('credentials:create')
  @Post('credentials/bulk-issue')
  bulkIssue(
    @CurrentUser() user: AuthUser,
    @Body() body: { userIds?: string[]; classId?: string; includeKidsGrades?: boolean },
  ) {
    return this.usersService.bulkIssueCredentials(
      this.requireSchool(user),
      user.sub,
      body || {},
    );
  }

  @RequirePermission('credentials:edit')
  @Post(':id/reset-password')
  resetPassword(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.usersService.resetSinglePassword(
      this.requireSchool(user),
      user.sub,
      id,
    );
  }

  @RequirePermission('users:edit')
  @Patch(':id/status')
  updateStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { status: UserStatus },
  ) {
    return this.usersService.updateStatus(
      this.requireSchool(user),
      user.sub,
      id,
      body.status,
    );
  }
}
