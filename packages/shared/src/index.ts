export type Locale = 'uz-Latn' | 'uz-Cyrl' | 'ru' | 'en';

export type ThemeMode = 'light' | 'dark' | 'system';

export type GradingSystemType = 'FIVE_POINT' | 'HUNDRED_POINT' | 'INTERNATIONAL';

export type CrudAction = 'view' | 'create' | 'edit' | 'delete';

export const SYSTEM_MODULES = [
  'analytics',
  'users',
  'credentials',
  'roles',
  'data_entry',
  'timetable',
  'tasks',
  'attendance',
  'grades',
  'notes',
  'homework',
  'rewards',
  'exams',
  'report_cards',
  'communication',
  'finance',
  'admissions',
  'hr',
  'lms',
  'library',
  'turnstile',
  'kitchen',
  'warehouse',
  'groups',
  'audit',
  'settings',
] as const;

export type SystemModule = (typeof SYSTEM_MODULES)[number];

export type PermissionCode = `${SystemModule}:${CrudAction}`;

export const ALL_PERMISSIONS: PermissionCode[] = SYSTEM_MODULES.flatMap((mod) =>
  (['view', 'create', 'edit', 'delete'] as CrudAction[]).map(
    (action) => `${mod}:${action}` as PermissionCode,
  ),
);

export const SYSTEM_ROLE_SLUGS = {
  PLATFORM_ADMIN: 'platform_admin',
  SUPER_ADMIN: 'super_admin',
  BRANCH_MANAGER: 'branch_manager',
  DEPUTY: 'deputy',
  ACADEMIC_COORDINATOR: 'academic_coordinator',
  FINANCE_MANAGER: 'finance_manager',
  HR_MANAGER: 'hr_manager',
  ADMISSIONS_OFFICER: 'admissions_officer',
  LIBRARIAN: 'librarian',
  MANAGER: 'manager',
  CHEF: 'chef',
  WAREHOUSE_KEEPER: 'warehouse_keeper',
  TEACHER: 'teacher',
  PARENT: 'parent',
  STUDENT: 'student',
} as const;

export type SystemRoleSlug = (typeof SYSTEM_ROLE_SLUGS)[keyof typeof SYSTEM_ROLE_SLUGS];

/**
 * Official Uzbekistan school performance metrics:
 * - Quality of knowledge (Bilim sifati %): share of grades >= 4 (on 5-point scale)
 * - Mastery (O'TM %): 5 = 100%, 4 = 64%, 3 = 36%, 2 = 16%
 */
export function calculateUzbekSchoolMetrics(fivePointGrades: number[]) {
  if (fivePointGrades.length === 0) {
    return { average: 0, qualityPercent: 0, otmPercent: 0 };
  }
  const sum = fivePointGrades.reduce((acc, g) => acc + g, 0);
  const average = Number((sum / fivePointGrades.length).toFixed(2));

  const qualityCount = fivePointGrades.filter((g) => g >= 4).length;
  const qualityPercent = Number(((qualityCount / fivePointGrades.length) * 100).toFixed(2));

  const otmWeights: Record<number, number> = { 5: 100, 4: 64, 3: 36, 2: 16 };
  const otmSum = fivePointGrades.reduce((acc, g) => acc + (otmWeights[Math.round(g)] ?? 0), 0);
  const otmPercent = Number((otmSum / fivePointGrades.length).toFixed(2));

  return { average, qualityPercent, otmPercent };
}

/**
 * Compute effective permissions: Union(RolePermissions) overridden by Per-User overrides.
 */
export function resolveEffectivePermissions(
  rolePermissions: string[],
  overrides: Array<{ permission: string; granted: boolean }>,
): Set<string> {
  const effective = new Set(rolePermissions);
  for (const ov of overrides) {
    if (ov.granted) {
      effective.add(ov.permission);
    } else {
      effective.delete(ov.permission);
    }
  }
  return effective;
}

/**
 * Check if a lesson date is locked according to the school's midnight (00:00) lock rule.
 */
export function isJournalDateLocked(
  lessonDate: Date,
  lockAtMidnight: boolean,
  now: Date = new Date(),
): boolean {
  if (!lockAtMidnight) return false;
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const lessonDayStart = new Date(
    lessonDate.getFullYear(),
    lessonDate.getMonth(),
    lessonDate.getDate(),
  );
  return lessonDayStart.getTime() < todayStart.getTime();
}
