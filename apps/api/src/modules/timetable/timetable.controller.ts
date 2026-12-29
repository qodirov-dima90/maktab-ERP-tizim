import {
  BadRequestException,
  Body,
  Controller,
  Get,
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

interface AssignmentInput {
  id: string;
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  teacher_id: string;
  teacher_name: string;
  room_id: string | null;
  room_name: string | null;
  hours_per_week: number;
  is_hard_subject: boolean;
}

interface SolvedSlot {
  assignment_id: string;
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  teacher_id: string;
  teacher_name: string;
  room_id: string | null;
  room_name: string | null;
  day_of_week: number;
  slot_number: number;
}

const DEFAULT_SLOT_TIMES: Record<number, { start: string; end: string }> = {
  1: { start: '08:30', end: '09:10' },
  2: { start: '09:15', end: '09:55' },
  3: { start: '10:00', end: '10:40' },
  4: { start: '10:45', end: '11:25' },
  5: { start: '11:30', end: '12:10' },
  6: { start: '12:10', end: '12:50' }, // Lunch
  7: { start: '12:55', end: '13:35' },
  8: { start: '13:40', end: '14:20' },
  9: { start: '14:25', end: '15:05' },
};

function solveWithFallback(
  assignments: AssignmentInput[],
  blocked: Array<{ target_type: string; target_id: string; day: number; slot: number }>,
  days: number,
  slotsPerDay: number,
  lunchSlot: number,
  minimizeGaps: boolean,
  hardMorning: boolean,
) {
  const activeSlots = Array.from({ length: slotsPerDay }, (_, i) => i + 1).filter(
    (s) => s !== lunchSlot,
  );
  const blockedSet = new Set(
    blocked.map((b) => `${b.target_type}:${b.target_id}:${b.day}:${b.slot}`),
  );

  const isBlocked = (a: AssignmentInput, d: number, s: number) =>
    blockedSet.has(`TEACHER:${a.teacher_id}:${d}:${s}`) ||
    blockedSet.has(`SUBJECT:${a.subject_id}:${d}:${s}`) ||
    (a.room_id ? blockedSet.has(`ROOM:${a.room_id}:${d}:${s}`) : false);

  const conflicts: Array<{ title: string; detail: string; suggestions: string[] }> = [];
  for (const a of assignments) {
    let open = 0;
    for (let d = 1; d <= days; d++) {
      for (const s of activeSlots) {
        if (!isBlocked(a, d, s)) open++;
      }
    }
    if (open < a.hours_per_week) {
      conflicts.push({
        title: `${a.teacher_name} — ${a.class_name} (${a.subject_name})`,
        detail: `Haftada ${a.hours_per_week} soat kerak, lekin cheklovlar sababli atigi ${open} ta ochiq katak qolgan.`,
        suggestions: [
          `${a.teacher_name} uchun yopiq soatlarni ochish`,
          'Yuklamani boshqa kunga taqsimlash',
        ],
      });
    }
  }
  if (conflicts.length > 0) {
    return { status: 'INFEASIBLE', engine: 'ts-fallback', variants: [], conflicts };
  }

  const variants = [];
  for (let vIdx = 0; vIdx < 3; vIdx++) {
    const classBusy = new Set<string>();
    const teacherBusy = new Set<string>();
    const roomBusy = new Set<string>();
    const placed: SolvedSlot[] = [];

    const ordered = [...assignments].sort((a, b) => {
      if (hardMorning && a.is_hard_subject !== b.is_hard_subject) {
        return a.is_hard_subject ? -1 : 1;
      }
      return b.hours_per_week - a.hours_per_week;
    });

    let failed = false;
    for (const a of ordered) {
      let left = a.hours_per_week;
      for (let pass = 0; pass < 2 && left > 0; pass++) {
        for (let step = 0; step < days && left > 0; step++) {
          const d = ((step + vIdx) % days) + 1;
          const slotsOrder =
            hardMorning && a.is_hard_subject
              ? [...activeSlots].sort((x, y) => x - y)
              : [...activeSlots].sort((x, y) => ((x + vIdx) % 7) - ((y + vIdx) % 7));
          for (const s of slotsOrder) {
            if (left <= 0) break;
            if (isBlocked(a, d, s)) continue;
            const cKey = `${a.class_id}:${d}:${s}`;
            const tKey = `${a.teacher_id}:${d}:${s}`;
            const rKey = a.room_id ? `${a.room_id}:${d}:${s}` : '';
            if (classBusy.has(cKey) || teacherBusy.has(tKey) || (rKey && roomBusy.has(rKey))) {
              continue;
            }
            const alreadyToday = placed.filter(
              (p) => p.assignment_id === a.id && p.day_of_week === d,
            ).length;
            if (pass === 0 && alreadyToday >= 1) continue;
            if (alreadyToday >= 2) continue;
            classBusy.add(cKey);
            teacherBusy.add(tKey);
            if (rKey) roomBusy.add(rKey);
            placed.push({
              assignment_id: a.id,
              class_id: a.class_id,
              class_name: a.class_name,
              subject_id: a.subject_id,
              subject_name: a.subject_name,
              teacher_id: a.teacher_id,
              teacher_name: a.teacher_name,
              room_id: a.room_id,
              room_name: a.room_name,
              day_of_week: d,
              slot_number: s,
            });
            left--;
          }
        }
      }
      if (left > 0) failed = true;
    }

    if (failed) continue;

    // Count teacher gaps
    const byTD = new Map<string, number[]>();
    let hardLate = 0;
    for (const p of placed) {
      const key = `${p.teacher_id}:${p.day_of_week}`;
      const list = byTD.get(key) ?? [];
      list.push(p.slot_number);
      byTD.set(key, list);
      if (assignments.find((x) => x.id === p.assignment_id)?.is_hard_subject && p.slot_number >= 4) {
        hardLate++;
      }
    }
    let gaps = 0;
    for (const list of byTD.values()) {
      if (list.length <= 1) continue;
      const min = Math.min(...list);
      const max = Math.max(...list);
      const occ = new Set(list);
      for (let s = min; s <= max; s++) {
        if (s !== lunchSlot && !occ.has(s)) gaps++;
      }
    }
    variants.push({
      variant_number: vIdx + 1,
      teacher_gaps: gaps,
      hard_subjects_late: hardLate,
      unmet_preferences: (minimizeGaps && gaps > 0 ? 1 : 0) + (hardMorning ? hardLate : 0),
      slots: placed.sort((a, b) => a.day_of_week - b.day_of_week || a.slot_number - b.slot_number),
    });
  }

  if (variants.length === 0) {
    return {
      status: 'INFEASIBLE',
      engine: 'ts-fallback',
      variants: [],
      conflicts: [
        {
          title: "Cheklovlar o'zaro ziddiyatga tushdi",
          detail: 'Ba\'zi sinf yoki ustoz soatlarini to\'qnashuvsiz joylashtirish imkonsiz bo\'ldi.',
          suggestions: ['Yopiq kataklarni kamaytiring', 'Python OR-Tools servisini ishga tushiring'],
        },
      ],
    };
  }

  variants.sort((a, b) => a.teacher_gaps - b.teacher_gaps || a.hard_subjects_late - b.hard_subjects_late);
  variants.forEach((v, i) => (v.variant_number = i + 1));

  return { status: 'OPTIMAL', engine: 'ts-fallback', variants, conflicts: [] };
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('timetable')
export class TimetableController {
  constructor(private readonly prisma: PrismaService) {}

  private requireSchool(user: AuthUser): string {
    if (!user.schoolId) throw new BadRequestException('School context required');
    return user.schoolId;
  }

  @Get('constraints')
  async listConstraints(@CurrentUser() user: AuthUser) {
    const schoolId = this.requireSchool(user);
    const [constraints, teachers, rooms, subjects] = await Promise.all([
      this.prisma.timetableConstraint.findMany({ where: { schoolId } }),
      this.prisma.user.findMany({
        where: { schoolId, roles: { some: { role: { slug: 'teacher' } } } },
        select: { id: true, firstName: true, lastName: true },
        orderBy: { lastName: 'asc' },
      }),
      this.prisma.room.findMany({ where: { schoolId }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      this.prisma.subject.findMany({ where: { schoolId }, select: { id: true, nameUzLatn: true, isHardSubject: true }, orderBy: { nameUzLatn: 'asc' } }),
    ]);
    return { constraints, teachers, rooms, subjects };
  }

  @RequirePermission('timetable:edit')
  @Post('constraints/toggle')
  async toggleConstraint(
    @CurrentUser() user: AuthUser,
    @Body() body: { targetType: 'TEACHER' | 'ROOM' | 'SUBJECT'; targetId: string; dayOfWeek: number; slotNumber: number },
  ) {
    const schoolId = this.requireSchool(user);
    const existing = await this.prisma.timetableConstraint.findUnique({
      where: {
        schoolId_targetType_targetId_dayOfWeek_slotNumber: {
          schoolId,
          targetType: body.targetType,
          targetId: body.targetId,
          dayOfWeek: Number(body.dayOfWeek),
          slotNumber: Number(body.slotNumber),
        },
      },
    });

    if (existing) {
      await this.prisma.timetableConstraint.delete({ where: { id: existing.id } });
      return { isBlocked: false };
    }

    await this.prisma.timetableConstraint.create({
      data: {
        schoolId,
        targetType: body.targetType,
        targetId: body.targetId,
        dayOfWeek: Number(body.dayOfWeek),
        slotNumber: Number(body.slotNumber),
        isBlocked: true,
      },
    });
    return { isBlocked: true };
  }

  @RequirePermission('timetable:create')
  @Post('auto-generate')
  async autoGenerate(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      days?: number;
      slotsPerDay?: number;
      lunchSlot?: number;
      minimizeTeacherGaps?: boolean;
      hardSubjectsMorning?: boolean;
    },
  ) {
    const schoolId = this.requireSchool(user);
    const days = body.days ?? 5;
    const slotsPerDay = body.slotsPerDay ?? 7;
    const lunchSlot = body.lunchSlot ?? 6;
    const minimizeGaps = body.minimizeTeacherGaps ?? true;
    const hardMorning = body.hardSubjectsMorning ?? true;

    const [teachingAssignments, constraints, rooms] = await Promise.all([
      this.prisma.teachingAssignment.findMany({
        where: { schoolId },
        include: {
          schoolClass: { select: { id: true, name: true } },
          subject: { select: { id: true, nameUzLatn: true, isHardSubject: true } },
          teacher: { select: { id: true, firstName: true, lastName: true } },
        },
      }),
      this.prisma.timetableConstraint.findMany({ where: { schoolId, isBlocked: true } }),
      this.prisma.room.findMany({ where: { schoolId }, select: { id: true, name: true } }),
    ]);

    let assignments: AssignmentInput[] = teachingAssignments.map((ta, idx) => ({
      id: ta.id,
      class_id: ta.classId,
      class_name: ta.schoolClass.name,
      subject_id: ta.subjectId,
      subject_name: ta.subject.nameUzLatn,
      teacher_id: ta.teacherId,
      teacher_name: `${ta.teacher.lastName} ${ta.teacher.firstName}`,
      room_id: rooms[idx % Math.max(1, rooms.length)]?.id ?? null,
      room_name: rooms[idx % Math.max(1, rooms.length)]?.name ?? null,
      hours_per_week: ta.hoursPerWeek,
      is_hard_subject: ta.subject.isHardSubject,
    }));

    // Fallback: derive assignments from existing active TimetableSlot frequencies
    if (assignments.length === 0) {
      const existingSlots = await this.prisma.timetableSlot.findMany({
        where: { schoolId, isActive: true },
        include: {
          schoolClass: { select: { id: true, name: true } },
          subject: { select: { id: true, nameUzLatn: true, isHardSubject: true } },
          teacher: { select: { id: true, firstName: true, lastName: true } },
          room: { select: { id: true, name: true } },
        },
      });
      const grouped = new Map<string, AssignmentInput>();
      for (const s of existingSlots) {
        const key = `${s.classId}:${s.subjectId}:${s.teacherId}`;
        const cur = grouped.get(key);
        if (cur) {
          cur.hours_per_week += 1;
        } else {
          grouped.set(key, {
            id: key,
            class_id: s.classId,
            class_name: s.schoolClass.name,
            subject_id: s.subjectId,
            subject_name: s.subject.nameUzLatn,
            teacher_id: s.teacherId,
            teacher_name: `${s.teacher.lastName} ${s.teacher.firstName}`,
            room_id: s.roomId,
            room_name: s.room?.name ?? null,
            hours_per_week: 1,
            is_hard_subject: s.subject.isHardSubject,
          });
        }
      }
      assignments = Array.from(grouped.values());
    }

    const blocked_slots = constraints.map((c) => ({
      target_type: c.targetType,
      target_id: c.targetId,
      day: c.dayOfWeek,
      slot: c.slotNumber,
    }));

    const rawSolverUrl = (process.env.TIMETABLE_SOLVER_URL || 'http://localhost:8000').trim().replace(/\/+$/, '');
    const solverUrl = /^https?:\/\//i.test(rawSolverUrl) ? rawSolverUrl : `http://${rawSolverUrl}`;
    try {
      const ctrl = new AbortController();
      const timeout = setTimeout(() => ctrl.abort(), 15000);
      const res = await fetch(`${solverUrl}/solve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          school_id: schoolId,
          days,
          slots_per_day: slotsPerDay,
          lunch_slot: lunchSlot,
          assignments,
          blocked_slots,
          preferences: {
            minimize_teacher_gaps: minimizeGaps,
            hard_subjects_morning: hardMorning,
          },
          variant_count: 3,
        }),
      });
      clearTimeout(timeout);
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // Solver unreachable — gracefully fall back to embedded TypeScript backtracking solver
    }

    return {
      school_id: schoolId,
      ...solveWithFallback(assignments, blocked_slots, days, slotsPerDay, lunchSlot, minimizeGaps, hardMorning),
    };
  }

  @RequirePermission('timetable:edit')
  @Post('publish')
  async publishVariant(
    @CurrentUser() user: AuthUser,
    @Body() body: { slots: SolvedSlot[] },
  ) {
    const schoolId = this.requireSchool(user);
    if (!Array.isArray(body.slots) || body.slots.length === 0) {
      throw new BadRequestException("E'lon qilish uchun darslar ro'yxati bo'sh");
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.timetableSlot.updateMany({ where: { schoolId }, data: { isActive: false } });
      await tx.timetableSlot.createMany({
        data: body.slots.map((s) => {
          const times = DEFAULT_SLOT_TIMES[s.slot_number] ?? { start: '08:30', end: '09:10' };
          return {
            schoolId,
            classId: s.class_id,
            subjectId: s.subject_id,
            teacherId: s.teacher_id,
            roomId: s.room_id || null,
            dayOfWeek: s.day_of_week,
            slotNumber: s.slot_number,
            startTime: times.start,
            endTime: times.end,
            isActive: true,
          };
        }),
      });
      await tx.auditLog.create({
        data: {
          schoolId,
          userId: user.sub,
          action: 'TIMETABLE_PUBLISHED',
          entity: 'TimetableSlot',
          newValue: { slotsCount: body.slots.length },
        },
      });
    });

    return { published: body.slots.length };
  }

  @Get('substitutes')
  async findSubstitutes(
    @CurrentUser() user: AuthUser,
    @Query('teacherId') teacherId?: string,
    @Query('dayOfWeek') dayOfWeek?: string,
    @Query('slotNumber') slotNumber?: string,
  ) {
    const schoolId = this.requireSchool(user);
    const day = Number(dayOfWeek || 1);
    const slot = Number(slotNumber || 1);

    const [teachers, busySlots] = await Promise.all([
      this.prisma.user.findMany({
        where: {
          schoolId,
          status: 'ACTIVE',
          roles: { some: { role: { slug: 'teacher' } } },
          ...(teacherId ? { id: { not: teacherId } } : {}),
        },
        select: { id: true, firstName: true, lastName: true, phone: true },
      }),
      this.prisma.timetableSlot.findMany({
        where: { schoolId, isActive: true, dayOfWeek: day, slotNumber: slot },
        select: { teacherId: true },
      }),
    ]);

    const busyIds = new Set(busySlots.map((b) => b.teacherId));
    return teachers.filter((t) => !busyIds.has(t.id));
  }
}
