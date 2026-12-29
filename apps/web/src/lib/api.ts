export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

const TOKEN_KEY = 'maktab_token';
const USER_KEY = 'maktab_user';

export interface StoredUser {
  id: string;
  login: string;
  firstName: string;
  lastName: string;
  locale: string;
  theme: string;
  fontSize?: string;
  nameFormat?: string;
  roles: string[];
  permissions: string[];
  school: {
    id: string;
    slug: string;
    name: string;
    primaryColor: string;
    gradingSystem: string;
    kidsModeMaxGrade?: number;
    journalLockMidnight?: boolean;
  } | null;
  studentProfile?: {
    id: string;
    studentCode: string;
    classId: string | null;
    className: string;
    gradeLevel: number;
    totalStars: number;
    spendablePoints: number;
    lifetimePoints: number;
  } | null;
  children?: Array<{
    id: string;
    studentCode: string;
    firstName: string;
    lastName: string;
    classId: string | null;
    className: string;
    gradeLevel: number;
    totalStars: number;
    spendablePoints: number;
    lifetimePoints: number;
    relationship: string;
  }>;
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredUser(): StoredUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as StoredUser) : null;
  } catch {
    return null;
  }
}

export function saveSession(token: string, user: StoredUser) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // ignore storage errors
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // ignore storage errors
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let msg = `So'rov xatosi (${res.status})`;
    try {
      const data = await res.json();
      if (Array.isArray(data?.message)) msg = data.message.join(', ');
      else if (typeof data?.message === 'string') msg = data.message;
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }

  return res.json() as Promise<T>;
}

export interface DashboardData {
  studentCount: number;
  classCount: number;
  teacherCount: number;
  attendancePercent: number;
  averageGrade: number;
  qualityPercent: number;
  otmPercent: number;
  attendanceBreakdown: {
    present: number;
    late: number;
    excused: number;
    absent: number;
  };
  classAverages: Array<{
    classId: string;
    className: string;
    gradeLevel: number;
    studentCount: number;
    averageGrade: number;
    qualityPercent: number;
    otmPercent: number;
    gradeCount: number;
  }>;
  gradeDistribution: {
    total: number;
    buckets: Array<{ grade: number; count: number; percent: number }>;
  };
  dailyAttendance: Array<{
    date: string;
    label: string;
    percent: number;
    total: number;
  }>;
  todayDayOfWeek: number;
  todayLessons: Array<{
    id: string;
    slotNumber: number;
    startTime: string;
    endTime: string;
    className: string;
    subject: string;
    teacher: string;
    room: string;
  }>;
  actionCenter: {
    turnstileNotInClassCount: number;
    turnstileAlerts: Array<{ fullName: string; className: string }>;
    debtorsCount: number;
    totalDebtUzs: number;
    pendingAdmissionsCount: number;
    kitchenShortagesCount: number;
    topKitchenShortage: { name: string; diff: number; unit: string } | null;
    openTasksCount: number;
  };
}

export const api = {
  auth: {
    login: (login: string, password: string) =>
      request<{
        accessToken: string;
        mustChangePassword: boolean;
        user: StoredUser;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ login, password }),
      }),
    changePassword: (newPassword: string) =>
      request<{ success: boolean }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      }),
    requestOtp: (phone: string) =>
      request<{ sent: boolean }>('/auth/forgot-password/request', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      }),
    verifyOtp: (phone: string, code: string, newPassword: string) =>
      request<{ success: boolean }>('/auth/forgot-password/verify', {
        method: 'POST',
        body: JSON.stringify({ phone, code, newPassword }),
      }),
    updatePreferences: (prefs: {
      locale?: string;
      theme?: string;
      fontSize?: string;
      nameFormat?: string;
    }) =>
      request('/auth/preferences', {
        method: 'PATCH',
        body: JSON.stringify(prefs),
      }),
    me: () => request<StoredUser>('/auth/me'),
  },

  academic: {
    dashboard: () => request<DashboardData>('/academic/dashboard'),
    structure: () =>
      request<{
        branches: Array<{ id: string; name: string; address?: string; phone?: string }>;
        buildings: Array<{ id: string; name: string; floorCount: number; branchId: string; branch: { id: string; name: string } }>;
        rooms: Array<{ id: string; name: string; floor: number; capacity: number; buildingId: string; building: { id: string; name: string } }>;
        academicYears: Array<{ id: string; name: string; isCurrent: boolean }>;
        classes: Array<{ id: string; name: string; gradeLevel: number; capacity: number; _count: { students: number } }>;
        subjects: Array<{ id: string; nameUzLatn: string; isHardSubject: boolean; isSplittable: boolean }>;
        counts: {
          branches: number;
          buildings: number;
          rooms: number;
          subjects: number;
          classes: number;
          students: number;
          parents: number;
          teachers: number;
        };
      }>('/academic/structure'),
    classes: () =>
      request<Array<{ id: string; name: string; gradeLevel: number; _count: { students: number } }>>('/academic/classes'),
    subjects: () =>
      request<Array<{ id: string; nameUzLatn: string }>>('/academic/subjects'),
    timetable: (classId?: string) =>
      request<
        Array<{
          id: string;
          dayOfWeek: number;
          slotNumber: number;
          startTime: string;
          endTime: string;
          schoolClass: { id: string; name: string };
          subject: { id: string; nameUzLatn: string };
          teacher: { id: string; firstName: string; lastName: string };
          room?: { id: string; name: string } | null;
        }>
      >(`/academic/timetable${classId ? `?classId=${encodeURIComponent(classId)}` : ''}`),
    createBranch: (body: { name: string; address?: string; phone?: string }) =>
      request('/academic/branches', { method: 'POST', body: JSON.stringify(body) }),
    createBuilding: (body: { branchId: string; name: string; floorCount?: number }) =>
      request('/academic/buildings', { method: 'POST', body: JSON.stringify(body) }),
    createRoom: (body: { buildingId: string; name: string; floor?: number; capacity?: number }) =>
      request('/academic/rooms', { method: 'POST', body: JSON.stringify(body) }),
    createClass: (body: { branchId: string; academicYearId: string; name: string; gradeLevel: number; capacity?: number }) =>
      request('/academic/classes', { method: 'POST', body: JSON.stringify(body) }),
    createSubject: (body: { nameUzLatn: string; nameUzCyrl?: string; nameRu?: string; nameEn?: string; isHardSubject?: boolean; isSplittable?: boolean }) =>
      request('/academic/subjects', { method: 'POST', body: JSON.stringify(body) }),
    importStudentsCsv: (body: {
      dryRun: boolean;
      rows: Array<{
        firstName: string;
        lastName: string;
        middleName?: string;
        className: string;
        parentName?: string;
        parentPhone?: string;
        isDemo?: boolean;
      }>;
    }) =>
      request<{
        dryRun: boolean;
        validCount?: number;
        createdCount?: number;
        errorCount: number;
        errors: Array<{ row: number; message: string }>;
        preview?: Array<{ row: number; firstName: string; lastName: string; className: string; parentPhone?: string }>;
        credentials?: Array<{ fullName: string; className: string; login: string; tempPassword: string; role: string }>;
      }>('/academic/students/import-csv', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    auditLogs: () =>
      request<
        Array<{
          id: string;
          action: string;
          entity: string | null;
          entityId: string | null;
          oldValue: unknown;
          newValue: unknown;
          createdAt: string;
          user: { id: string; login: string; firstName: string; lastName: string } | null;
        }>
      >('/academic/audit-logs'),
  },

  journal: {
    lessons: (date?: string) =>
      request<
        Array<{
          lessonInstanceId: string;
          date: string;
          isLocked: boolean;
          markedCount: number;
          slot: {
            id: string;
            slotNumber: number;
            startTime: string;
            endTime: string;
            schoolClass: { id: string; name: string; gradeLevel: number };
            subject: { id: string; nameUzLatn: string };
            teacher: { id: string; firstName: string; lastName: string };
          };
        }>
      >(`/journal/lessons${date ? `?date=${encodeURIComponent(date)}` : ''}`),
    grid: (classId: string, subjectId: string) =>
      request<{
        students: Array<{ id: string; user: { id: string; firstName: string; lastName: string } }>;
        grades: Array<{ id: string; studentId: string; value: number; date: string; workType: string }>;
        attendances: Array<{ id: string; studentId: string; status: string; lessonInstance: { date: string } }>;
      }>(`/journal/grid?classId=${encodeURIComponent(classId)}&subjectId=${encodeURIComponent(subjectId)}`),
    upsertGrade: (body: { studentId: string; subjectId: string; date: string; value: number | null; workType?: string }) =>
      request('/journal/grades/upsert', { method: 'POST', body: JSON.stringify(body) }),
    markAttendance: (body: { lessonInstanceId: string; records: Array<{ studentId: string; status: string; reason?: string }> }) =>
      request<{ updated: number }>('/journal/attendance', { method: 'POST', body: JSON.stringify(body) }),
    homework: (classId?: string) =>
      request<
        Array<{
          id: string;
          title: string;
          description?: string;
          dueDate: string;
          targetMode: string;
          targetTier?: string;
          schoolClass: { id: string; name: string };
          subject: { id: string; nameUzLatn: string };
          submissions: Array<{ id: string; status: string; score: number | null }>;
        }>
      >(`/journal/homework${classId ? `?classId=${encodeURIComponent(classId)}` : ''}`),
    createHomework: (body: { classId: string; subjectId: string; title: string; dueDate: string; targetMode?: string; targetTier?: string; telegramReminder?: boolean }) =>
      request('/journal/homework', { method: 'POST', body: JSON.stringify(body) }),
    notes: () =>
      request<
        Array<{
          id: string;
          title: string;
          points: number;
          isPositive: boolean;
          context: string;
          createdAt: string;
          student: { user: { firstName: string; lastName: string }; schoolClass: { name: string } | null };
          author: { firstName: string; lastName: string };
        }>
      >('/journal/notes'),
    createNote: (body: { studentId: string; title: string; points: number; context?: string }) =>
      request('/journal/notes', { method: 'POST', body: JSON.stringify(body) }),
    reportCard: (classId?: string) =>
      request<{
        subjects: Array<{ id: string; nameUzLatn: string }>;
        rows: Array<{
          studentId: string;
          fullName: string;
          className: string;
          subjectAverages: Record<string, number | null>;
          average: number;
          qualityPercent: number;
          otmPercent: number;
          attendancePercent: number;
          missedCount: number;
          rank: number;
        }>;
        subjectSummary: Array<{ subjectId: string; name: string; average: number; qualityPercent: number; otmPercent: number }>;
        overall: { average: number; qualityPercent: number; otmPercent: number };
      }>(`/journal/report-card${classId ? `?classId=${encodeURIComponent(classId)}` : ''}`),
    kidsScreen: (studentId?: string) =>
      request<{
        student: { id: string; fullName: string; className: string };
        totalStars: number;
        nextBadgeStarsRemaining: number;
        badgesUnlocked: string[];
        positiveNotes: Array<{ id: string; title: string; points: number; context: string; createdAt: string }>;
        certificates: Array<{ id: string; title: string; subtitle: string | null; issuedAt: string }>;
      }>(`/journal/kids-screen${studentId ? `?studentId=${encodeURIComponent(studentId)}` : ''}`),
    gifts: () =>
      request<Array<{ id: string; name: string; pointsCost: number; stock: number }>>('/journal/gifts'),
    redeemGift: (giftId: string, studentId?: string) =>
      request<{ student: { spendablePoints: number; lifetimePoints: number }; gift: { id: string; name: string; stock: number } }>(
        `/journal/gifts/${encodeURIComponent(giftId)}/redeem`,
        { method: 'POST', body: JSON.stringify({ studentId }) },
      ),
  },

  users: {
    list: (params?: { role?: string; classId?: string; search?: string }) => {
      const qs = new URLSearchParams();
      if (params?.role) qs.set('role', params.role);
      if (params?.classId) qs.set('classId', params.classId);
      if (params?.search) qs.set('search', params.search);
      const q = qs.toString();
      return request<
        Array<{
          id: string;
          login: string;
          firstName: string;
          lastName: string;
          middleName: string | null;
          phone: string | null;
          status: string;
          mustChangePassword: boolean;
          lastLoginAt: string | null;
          roles: Array<{ role: { id: string; slug: string; nameUzLatn: string } }>;
          studentProfile: {
            id: string;
            studentCode: string;
            status: string;
            schoolClass: { id: string; name: string; gradeLevel: number } | null;
          } | null;
        }>
      >(`/users${q ? `?${q}` : ''}`);
    },
    create: (body: {
      firstName: string;
      lastName: string;
      middleName?: string;
      phone?: string;
      roleSlugs?: string[];
      classId?: string;
      isDemo?: boolean;
    }) =>
      request<{ user: { id: string; login: string; firstName: string; lastName: string }; tempPassword: string }>(
        '/users',
        { method: 'POST', body: JSON.stringify(body) },
      ),
    bulkIssue: (body: { userIds?: string[]; classId?: string; includeKidsGrades?: boolean }) =>
      request<{
        count: number;
        issued: Array<{ userId: string; fullName: string; className: string; login: string; tempPassword: string }>;
      }>('/users/credentials/bulk-issue', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    resetPassword: (userId: string) =>
      request<{ login: string; tempPassword: string }>(
        `/users/${encodeURIComponent(userId)}/reset-password`,
        { method: 'POST' },
      ),
    updateStatus: (userId: string, status: 'ACTIVE' | 'BLOCKED' | 'ARCHIVED') =>
      request(`/users/${encodeURIComponent(userId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
  },

  roles: {
    list: () =>
      request<
        Array<{
          id: string;
          slug: string;
          nameUzLatn: string;
          nameUzCyrl: string;
          nameRu: string;
          nameEn: string;
          isSystem: boolean;
          userCount: number;
          permissions: string[];
        }>
      >('/roles'),
    create: (body: {
      slug: string;
      nameUzLatn: string;
      nameUzCyrl?: string;
      nameRu?: string;
      nameEn?: string;
      permissions?: string[];
    }) => request('/roles', { method: 'POST', body: JSON.stringify(body) }),
    updatePermissions: (roleId: string, permissions: string[]) =>
      request(`/roles/${encodeURIComponent(roleId)}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissions }),
      }),
  },

  telegram: {
    authMiniApp: (initData: string) =>
      request<{
        linked: boolean;
        accessToken?: string;
        telegramId?: string;
        user?: {
          id: string;
          firstName: string;
          lastName: string;
          roles: string[];
          children: Array<{
            id: string;
            name: string;
            className: string;
            gradeLevel: number;
            stars: number;
            points: number;
          }>;
        };
      }>('/telegram/mini-app/auth', {
        method: 'POST',
        body: JSON.stringify({ initData }),
      }),
  },

  timetable: {
    constraints: () =>
      request<{
        constraints: Array<{ id: string; targetType: string; targetId: string; dayOfWeek: number; slotNumber: number }>;
        teachers: Array<{ id: string; firstName: string; lastName: string }>;
        rooms: Array<{ id: string; name: string }>;
        subjects: Array<{ id: string; nameUzLatn: string; isHardSubject: boolean }>;
      }>('/timetable/constraints'),
    toggleConstraint: (body: { targetType: 'TEACHER' | 'ROOM' | 'SUBJECT'; targetId: string; dayOfWeek: number; slotNumber: number }) =>
      request<{ isBlocked: boolean }>('/timetable/constraints/toggle', { method: 'POST', body: JSON.stringify(body) }),
    autoGenerate: (body: { days?: number; slotsPerDay?: number; lunchSlot?: number; minimizeTeacherGaps?: boolean; hardSubjectsMorning?: boolean }) =>
      request<{
        status: string;
        engine: string;
        variants: Array<{
          variant_number: number;
          teacher_gaps: number;
          hard_subjects_late: number;
          unmet_preferences: number;
          slots: Array<{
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
          }>;
        }>;
        conflicts: Array<{ title: string; detail: string; suggestions: string[] }>;
      }>('/timetable/auto-generate', { method: 'POST', body: JSON.stringify(body) }),
    publish: (slots: Array<Record<string, unknown>>) =>
      request<{ published: number }>('/timetable/publish', { method: 'POST', body: JSON.stringify({ slots }) }),
    substitutes: (params: { teacherId?: string; dayOfWeek: number; slotNumber: number }) => {
      const qs = new URLSearchParams({ dayOfWeek: String(params.dayOfWeek), slotNumber: String(params.slotNumber) });
      if (params.teacherId) qs.set('teacherId', params.teacherId);
      return request<Array<{ id: string; firstName: string; lastName: string; phone: string | null }>>(`/timetable/substitutes?${qs.toString()}`);
    },
  },

  finance: {
    summary: () =>
      request<{
        totalBilled: number;
        totalCollected: number;
        totalDebt: number;
        overdueDebt: number;
        totalExpenses: number;
        netResult: number;
        debtorsCount: number;
        byMethod: Record<string, number>;
        debtByClass: Array<{ className: string; amount: number }>;
        debtors: Array<{ invoiceId: string; studentName: string; className: string; month: string; remaining: number; status: string }>;
      }>('/finance/summary'),
    invoices: (status?: string) =>
      request<Array<{
        id: string;
        studentId: string;
        studentName: string;
        className: string;
        month: string;
        amount: number;
        paidAmount: number;
        remaining: number;
        status: string;
        dueDate: string;
      }>>(`/finance/invoices${status ? `?status=${encodeURIComponent(status)}` : ''}`),
    generateMonthly: (month: string, amount: number) =>
      request<{ month: string; createdCount: number; skippedExisting: number }>('/finance/invoices/generate-monthly', {
        method: 'POST',
        body: JSON.stringify({ month, amount }),
      }),
    payInvoice: (invoiceId: string, amount: number, method: string) =>
      request(`/finance/invoices/${encodeURIComponent(invoiceId)}/pay`, {
        method: 'POST',
        body: JSON.stringify({ amount, method }),
      }),
    plans: () => request<Array<{ id: string; name: string; monthlyAmount: number }>>('/finance/plans'),
    expenses: () => request<Array<{ id: string; category: string; title: string; amount: number; spentAt: string }>>('/finance/expenses'),
    createExpense: (body: { category: string; title: string; amount: number }) =>
      request('/finance/expenses', { method: 'POST', body: JSON.stringify(body) }),
  },

  admissions: {
    list: (stage?: string, search?: string) => {
      const qs = new URLSearchParams();
      if (stage && stage !== 'ALL') qs.set('stage', stage);
      if (search) qs.set('search', search);
      const q = qs.toString();
      return request<{
        stageCounts: Record<string, number>;
        applications: Array<{
          id: string;
          appNumber: string;
          childName: string;
          targetGrade: number;
          parentName: string;
          parentPhone: string;
          stage: string;
          notes: string | null;
          createdAt: string;
        }>;
      }>(`/admissions${q ? `?${q}` : ''}`);
    },
    create: (body: { childName: string; targetGrade: number; parentName: string; parentPhone: string; notes?: string }) =>
      request('/admissions', { method: 'POST', body: JSON.stringify(body) }),
    submitPublic: (slug: string, body: { childName: string; targetGrade: number; parentName: string; parentPhone: string; notes?: string }) =>
      request<{ appNumber: string; schoolName: string; message: string }>(`/admissions/public/${encodeURIComponent(slug)}`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    updateStage: (id: string, stage: string) =>
      request(`/admissions/${encodeURIComponent(id)}/stage`, { method: 'PATCH', body: JSON.stringify({ stage }) }),
    enroll: (id: string) =>
      request<{
        student: { studentCode: string; className: string; login: string; tempPassword: string };
        parentCredentials: { login: string; tempPassword: string } | null;
      }>(`/admissions/${encodeURIComponent(id)}/enroll`, { method: 'POST', body: JSON.stringify({}) }),
  },

  hr: {
    staff: () =>
      request<{
        totalStaff: number;
        payrollFund: number;
        staff: Array<{
          id: string;
          userId: string;
          fullName: string;
          login: string;
          department: string | null;
          position: string | null;
          workStartTime: string;
          workEndTime: string;
          baseSalary: number;
          timesheet: { daysPresent: number; workedHours: number; lateCount: number; lateMinutes: number; absentDays: number };
          pendingLeaves: number;
        }>;
      }>('/hr/staff'),
    leaves: () =>
      request<Array<{ id: string; staffName: string; position: string | null; startDate: string; endDate: string; reason: string | null; status: string }>>('/hr/leaves'),
    requestLeave: (body: { startDate: string; endDate: string; reason?: string }) =>
      request('/hr/leaves', { method: 'POST', body: JSON.stringify(body) }),
    updateLeaveStatus: (id: string, status: 'APPROVED' | 'REJECTED') =>
      request(`/hr/leaves/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    payroll: () =>
      request<Array<{ id: string; month: string; status: string; totalAmount: number; items: Array<{ fullName: string; position: string; baseSalary: number; bonus: number; netSalary: number }> }>>('/hr/payroll'),
    generatePayroll: (month: string) =>
      request<{ id: string; month: string; totalAmount: number; items: Array<{ fullName: string; position: string; baseSalary: number; bonus: number; netSalary: number }> }>('/hr/payroll', {
        method: 'POST',
        body: JSON.stringify({ month }),
      }),
  },

  lms: {
    courses: () =>
      request<Array<{
        id: string;
        title: string;
        description: string | null;
        schoolClass: { id: string; name: string };
        subject: { id: string; nameUzLatn: string };
        materials: Array<{
          id: string;
          title: string;
          type: 'VIDEO' | 'PDF' | 'LINK' | 'QUIZ';
          content: string | null;
          fileUrl: string | null;
          _count: { quizAttempts: number };
        }>;
      }>>('/lms/courses'),
    submitQuiz: (materialId: string, answers: Record<string, number>, recordGrade = false) =>
      request<{
        score: number;
        maxScore: number;
        percent: number;
        fivePointGrade: number;
        results: Array<{ id: string; isCorrect: boolean; correctIndex: number }>;
      }>(`/lms/quizzes/${encodeURIComponent(materialId)}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers, recordGrade }),
      }),
  },

  turnstile: {
    today: (status?: string) =>
      request<{
        date: string;
        summary: { all: number; notInClass: number; inSchool: number; notEntered: number; exited: number };
        students: Array<{ studentId: string; userId: string; fullName: string; className: string; status: string; arrivedAt: string | null; lastDirection: string | null }>;
      }>(`/turnstile/today${status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : ''}`),
    devices: () => request<Array<{ id: string; name: string; vendor: string; ipAddress: string | null; isOnline: boolean }>>('/turnstile/devices'),
    cards: () => request<Array<{ id: string; cardUid: string; isActive: boolean; user: { id: string; firstName: string; lastName: string } }>>('/turnstile/cards'),
    ingestTap: (cardUid: string, direction: 'IN' | 'OUT') =>
      request('/turnstile/ingest', { method: 'POST', body: JSON.stringify({ cardUid, direction }) }),
  },

  warehouse: {
    items: () => request<Array<{ id: string; name: string; unit: string; balance: number }>>('/warehouse/items'),
    movements: () => request<Array<{ id: string; type: string; quantity: number; reason: string | null; supplier: string | null; priceUzs: number | null; createdAt: string; item: { name: string; unit: string } }>>('/warehouse/movements'),
    createMovement: (body: { itemId: string; type: 'IN' | 'OUT'; quantity: number; reason?: string; supplier?: string; priceUzs?: number }) =>
      request('/warehouse/movements', { method: 'POST', body: JSON.stringify(body) }),
    reconcile: (counts: Array<{ itemId: string; actualQuantity: number; reason?: string }>) =>
      request<{ adjustedCount: number; adjustments: Array<{ item: string; diff: number; newBalance: number }> }>('/warehouse/inventory', {
        method: 'POST',
        body: JSON.stringify({ counts }),
      }),
  },

  kitchen: {
    menu: () => request<Array<{ id: string; date: string; mealType: string; dishName: string; portions: number }>>('/kitchen/menu'),
    sufficiency: (days: number) =>
      request<{
        days: number;
        shortages: Array<{ itemId: string; name: string; unit: string; needed: number; inStock: number; diff: number }>;
        sufficient: Array<{ itemId: string; name: string; unit: string; needed: number; inStock: number; diff: number }>;
      }>(`/kitchen/sufficiency?days=${days}`),
  },

  library: {
    books: () => request<Array<{ id: string; title: string; author: string | null; isbn: string | null; copies: number; available: number }>>('/library/books'),
    loans: () => request<Array<{ id: string; borrowedAt: string; dueAt: string; returnedAt: string | null; book: { title: string }; student: { user: { firstName: string; lastName: string } } }>>('/library/loans'),
    createLoan: (bookId: string, studentId: string) =>
      request('/library/loans', { method: 'POST', body: JSON.stringify({ bookId, studentId }) }),
    returnLoan: (loanId: string) =>
      request(`/library/loans/${encodeURIComponent(loanId)}/return`, { method: 'POST' }),
  },

  tasks: {
    list: () =>
      request<{
        summary: { inProgress: number; overdue: number; done: number };
        assignees: Array<{ name: string; total: number; done: number }>;
        tasks: Array<{ id: string; title: string; dueDate: string; status: string; assignee: { firstName: string; lastName: string } }>;
      }>('/tasks'),
    updateStatus: (id: string, status: 'IN_PROGRESS' | 'DONE' | 'OVERDUE') =>
      request(`/tasks/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  },
};

export function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  // UTF-8 BOM so Microsoft Excel opens Uzbek Cyrillic and Latin characters cleanly
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
