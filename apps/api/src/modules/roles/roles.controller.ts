import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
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
@Controller('roles')
export class RolesController {
  constructor(private readonly prisma: PrismaService) {}

  private requireSchool(user: AuthUser): string {
    if (!user.schoolId) throw new BadRequestException('School context required');
    return user.schoolId;
  }

  @Get()
  async listRoles(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    const roles = await this.prisma.role.findMany({
      where: { schoolId },
      include: {
        permissions: { select: { permission: true } },
        _count: { select: { users: true } },
      },
      orderBy: [{ isSystem: 'desc' }, { nameUzLatn: 'asc' }],
    });

    return roles.map((r) => ({
      id: r.id,
      slug: r.slug,
      nameUzLatn: r.nameUzLatn,
      nameUzCyrl: r.nameUzCyrl,
      nameRu: r.nameRu,
      nameEn: r.nameEn,
      isSystem: r.isSystem,
      userCount: r._count.users,
      permissions: r.permissions.map((p) => p.permission),
    }));
  }

  @RequirePermission('roles:create')
  @Post()
  async createRole(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      slug: string;
      nameUzLatn: string;
      nameUzCyrl?: string;
      nameRu?: string;
      nameEn?: string;
      permissions?: string[];
    },
  ) {
    const schoolId = this.requireSchool(user);
    const slug = (body.slug || body.nameUzLatn)
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!slug || !body.nameUzLatn?.trim()) {
      throw new BadRequestException('Rol nomi va slug majburiy');
    }

    const exists = await this.prisma.role.findUnique({
      where: { schoolId_slug: { schoolId, slug } },
    });
    if (exists) {
      throw new BadRequestException(`Bunday rol mavjud: ${slug}`);
    }

    const perms = Array.from(new Set(body.permissions ?? []));
    const created = await this.prisma.role.create({
      data: {
        schoolId,
        slug,
        nameUzLatn: body.nameUzLatn.trim(),
        nameUzCyrl: body.nameUzCyrl?.trim() || body.nameUzLatn.trim(),
        nameRu: body.nameRu?.trim() || body.nameUzLatn.trim(),
        nameEn: body.nameEn?.trim() || body.nameUzLatn.trim(),
        isSystem: false,
        permissions: {
          create: perms.map((permission) => ({ permission })),
        },
      },
      include: { permissions: { select: { permission: true } } },
    });

    await this.prisma.auditLog.create({
      data: {
        schoolId,
        userId: user.sub,
        action: 'ROLE_CREATED',
        entity: 'Role',
        entityId: created.id,
        newValue: { slug: created.slug, permissionsCount: perms.length },
      },
    });

    return {
      ...created,
      permissions: created.permissions.map((p) => p.permission),
      userCount: 0,
    };
  }

  @RequirePermission('roles:edit')
  @Put(':id/permissions')
  async updateRolePermissions(
    @CurrentUser() user: AuthUser,
    @Param('id') roleId: string,
    @Body() body: { permissions: string[] },
  ) {
    const schoolId = this.requireSchool(user);
    const role = await this.prisma.role.findFirst({ where: { id: roleId, schoolId } });
    if (!role) throw new NotFoundException('Rol topilmadi');

    const perms = Array.from(new Set(body.permissions ?? []));
    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      if (perms.length > 0) {
        await tx.rolePermission.createMany({
          data: perms.map((permission) => ({ roleId: role.id, permission })),
        });
      }
      await tx.auditLog.create({
        data: {
          schoolId,
          userId: user.sub,
          action: 'ROLE_PERMISSIONS_UPDATED',
          entity: 'Role',
          entityId: role.id,
          newValue: { roleSlug: role.slug, permissionsCount: perms.length },
        },
      });
    });

    return { roleId: role.id, permissions: perms };
  }

  @RequirePermission('roles:edit')
  @Put('users/:userId/roles')
  async assignUserRoles(
    @CurrentUser() user: AuthUser,
    @Param('userId') targetUserId: string,
    @Body() body: { roleIds: string[] },
  ) {
    const schoolId = this.requireSchool(user);
    const target = await this.prisma.user.findFirst({
      where: { id: targetUserId, schoolId },
    });
    if (!target) throw new NotFoundException('Foydalanuvchi topilmadi');

    const validRoles = await this.prisma.role.findMany({
      where: { schoolId, id: { in: body.roleIds ?? [] } },
      select: { id: true, slug: true },
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { userId: target.id } });
      if (validRoles.length > 0) {
        await tx.userRole.createMany({
          data: validRoles.map((r) => ({ userId: target.id, roleId: r.id })),
        });
      }
      await tx.auditLog.create({
        data: {
          schoolId,
          userId: user.sub,
          action: 'USER_ROLES_UPDATED',
          entity: 'User',
          entityId: target.id,
          newValue: { roles: validRoles.map((r) => r.slug) },
        },
      });
    });

    return { userId: target.id, roles: validRoles };
  }

  @RequirePermission('roles:edit')
  @Put('users/:userId/overrides')
  async upsertUserOverrides(
    @CurrentUser() user: AuthUser,
    @Param('userId') targetUserId: string,
    @Body() body: { overrides: Array<{ permission: string; granted: boolean }> },
  ) {
    const schoolId = this.requireSchool(user);
    const target = await this.prisma.user.findFirst({
      where: { id: targetUserId, schoolId },
    });
    if (!target) throw new NotFoundException('Foydalanuvchi topilmadi');

    for (const ov of body.overrides ?? []) {
      await this.prisma.userPermissionOverride.upsert({
        where: { userId_permission: { userId: target.id, permission: ov.permission } },
        update: { granted: ov.granted },
        create: { userId: target.id, permission: ov.permission, granted: ov.granted },
      });
    }

    return { userId: target.id, updated: body.overrides?.length ?? 0 };
  }
}
