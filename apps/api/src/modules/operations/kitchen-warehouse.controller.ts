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
import { PrismaService } from '../../common/prisma.service';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  PermissionGuard,
  RequirePermission,
} from '../../common/auth.guard';

interface MenuIngredient {
  itemId: string;
  gramsPerPortion: number;
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller()
export class KitchenWarehouseController {
  constructor(private readonly prisma: PrismaService) {}

  private requireSchool(user: AuthUser): string {
    if (!user.schoolId) throw new BadRequestException('School context required');
    return user.schoolId;
  }

  @Get('warehouse/items')
  listItems(@CurrentUser() user: AuthUser) {
    return this.prisma.warehouseItem.findMany({
      where: { schoolId: this.requireSchool(user) },
      orderBy: { name: 'asc' },
    });
  }

  @RequirePermission('warehouse:create')
  @Post('warehouse/items')
  createItem(
    @CurrentUser() user: AuthUser,
    @Body() body: { name: string; unit: string; balance?: number },
  ) {
    return this.prisma.warehouseItem.create({
      data: {
        schoolId: this.requireSchool(user),
        name: body.name.trim(),
        unit: body.unit || 'kg',
        balance: Number(body.balance || 0),
      },
    });
  }

  @Get('warehouse/movements')
  async listMovements(@CurrentUser() user: AuthUser) {
    const rows = await this.prisma.stockMovement.findMany({
      where: { item: { schoolId: this.requireSchool(user) } },
      include: { item: { select: { id: true, name: true, unit: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((r) => ({ ...r, priceUzs: r.priceUzs ? Number(r.priceUzs) : null }));
  }

  /** Atomic ledger stock movement (IN or OUT) updating WarehouseItem.balance */
  @RequirePermission('warehouse:create')
  @Post('warehouse/movements')
  async createMovement(
    @CurrentUser() user: AuthUser,
    @Body() body: { itemId: string; type: 'IN' | 'OUT'; quantity: number; reason?: string; supplier?: string; priceUzs?: number },
  ) {
    const schoolId = this.requireSchool(user);
    const qty = Number(body.quantity);
    if (!qty || qty <= 0) throw new BadRequestException("Miqdor musbat bo'lishi kerak");

    return this.prisma.$transaction(async (tx) => {
      const item = await tx.warehouseItem.findFirst({ where: { id: body.itemId, schoolId } });
      if (!item) throw new NotFoundException('Mahsulot topilmadi');

      const delta = body.type === 'OUT' ? -qty : qty;
      const newBalance = Number((item.balance + delta).toFixed(2));
      if (newBalance < 0) throw new BadRequestException(`Omborda yetarli qoldiq yo'q (${item.balance} ${item.unit})`);

      const mv = await tx.stockMovement.create({
        data: {
          itemId: item.id,
          type: body.type,
          quantity: qty,
          reason: body.reason || null,
          supplier: body.supplier || null,
          priceUzs: body.priceUzs ? BigInt(Math.round(Number(body.priceUzs))) : null,
        },
      });

      const updated = await tx.warehouseItem.update({
        where: { id: item.id },
        data: { balance: newBalance },
      });

      return {
        movement: { ...mv, priceUzs: mv.priceUzs ? Number(mv.priceUzs) : null },
        item: updated,
      };
    });
  }

  /** Inventory count reconciliation (Inventarizatsiya) creating INVENTORY_ADJUSTMENT movements */
  @RequirePermission('warehouse:edit')
  @Post('warehouse/inventory')
  async reconcileInventory(
    @CurrentUser() user: AuthUser,
    @Body() body: { counts: Array<{ itemId: string; actualQuantity: number; reason?: string }> },
  ) {
    const schoolId = this.requireSchool(user);
    const adjustments = [];
    for (const c of body.counts ?? []) {
      const item = await this.prisma.warehouseItem.findFirst({ where: { id: c.itemId, schoolId } });
      if (!item) continue;
      const diff = Number((Number(c.actualQuantity) - item.balance).toFixed(2));
      if (diff === 0) continue;

      await this.prisma.stockMovement.create({
        data: {
          itemId: item.id,
          type: 'INVENTORY_ADJUSTMENT',
          quantity: diff,
          reason: c.reason || 'Inventarizatsiya farqi',
        },
      });

      const updated = await this.prisma.warehouseItem.update({
        where: { id: item.id },
        data: { balance: Number(c.actualQuantity) },
      });
      adjustments.push({ item: updated.name, diff, newBalance: updated.balance });
    }
    return { adjustedCount: adjustments.length, adjustments };
  }

  @Get('kitchen/menu')
  listMenus(@CurrentUser() user: AuthUser) {
    return this.prisma.kitchenMenu.findMany({
      where: { schoolId: this.requireSchool(user) },
      orderBy: [{ date: 'asc' }, { mealType: 'asc' }],
    });
  }

  @RequirePermission('kitchen:create')
  @Post('kitchen/menu')
  createMenu(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      date: string;
      mealType: 'BREAKFAST' | 'LUNCH';
      dishName: string;
      portions: number;
      ingredients: MenuIngredient[];
    },
  ) {
    return this.prisma.kitchenMenu.create({
      data: {
        schoolId: this.requireSchool(user),
        date: new Date(body.date),
        mealType: body.mealType || 'LUNCH',
        dishName: body.dishName.trim(),
        portions: Number(body.portions || 684),
        ingredients: (body.ingredients ?? []) as unknown as object,
      },
    });
  }

  /** "Etarlimi?" check scaled across 1, 3, or 5 days */
  @Get('kitchen/sufficiency')
  async checkSufficiency(
    @CurrentUser() user: AuthUser,
    @Query('days') daysParam?: string,
  ) {
    const schoolId = this.requireSchool(user);
    const days = Math.max(1, Math.min(30, Number(daysParam || 1)));
    const [items, menus] = await Promise.all([
      this.prisma.warehouseItem.findMany({ where: { schoolId } }),
      this.prisma.kitchenMenu.findMany({ where: { schoolId } }),
    ]);

    const requiredByItem = new Map<string, number>();
    for (const m of menus) {
      const ings = (m.ingredients as unknown as MenuIngredient[]) ?? [];
      for (const ing of ings) {
        const neededKg = (Number(ing.gramsPerPortion) * m.portions) / 1000;
        requiredByItem.set(
          ing.itemId,
          (requiredByItem.get(ing.itemId) ?? 0) + neededKg * days,
        );
      }
    }

    const shortages = [];
    const sufficient = [];

    for (const item of items) {
      const needed = Number((requiredByItem.get(item.id) ?? 0).toFixed(1));
      if (needed <= 0) continue;
      const diff = Number((item.balance - needed).toFixed(1));
      const row = {
        itemId: item.id,
        name: item.name,
        unit: item.unit,
        needed,
        inStock: item.balance,
        diff,
      };
      if (diff < 0) shortages.push(row);
      else sufficient.push(row);
    }

    return { days, shortages, sufficient };
  }
}
