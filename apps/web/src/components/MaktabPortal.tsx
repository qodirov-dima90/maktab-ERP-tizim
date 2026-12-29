'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  BookMarked,
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  ClipboardList,
  Clock,
  Database,
  DoorOpen,
  FileBarChart2,
  GraduationCap,
  History,
  Home,
  KeyRound,
  ListTodo,
  Lock,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Search,
  Send,
  Settings,
  Shield,
  Sparkles,
  Star,
  Sun,
  UserPlus,
  Utensils,
  Wallet,
  Wand2,
  X,
} from 'lucide-react';
import { calculateUzbekSchoolMetrics, type Locale, type ThemeMode } from '@maktab/shared';
import { DICTIONARIES } from '@/lib/i18n';
import {
  api,
  clearSession,
  getStoredToken,
  getStoredUser,
  type DashboardData,
  type StoredUser,
} from '@/lib/api';
import { CredentialsTab } from './tabs/CredentialsTab';
import { DataEntryTab } from './tabs/DataEntryTab';
import { RolesTab } from './tabs/RolesTab';
import { AuditLogTab, ReportsTab } from './tabs/ReportsAndAuditTab';
import { FinanceTab } from './tabs/FinanceTab';
import { AdmissionsTab } from './tabs/AdmissionsTab';
import { HrTab } from './tabs/HrTab';
import { AutoTimetableTab } from './tabs/AutoTimetableTab';
import { LmsTab } from './tabs/LmsTab';
import { TurnstileTab } from './tabs/TurnstileTab';
import { KitchenWarehouseTab } from './tabs/KitchenWarehouseTab';
import { LibraryTab, TasksTab } from './tabs/LibraryAndTasksTab';
import { DirectorDashboard } from './dashboards/DirectorDashboard';

type RoleKey = 'super_admin' | 'teacher' | 'parent' | 'student';
type TabKey =
  | 'dashboard'
  | 'journal'
  | 'attendance'
  | 'homework'
  | 'timetable'
  | 'autoTimetable'
  | 'notes'
  | 'kidsMode'
  | 'finance'
  | 'admissions'
  | 'hr'
  | 'lms'
  | 'turnstile'
  | 'kitchenWarehouse'
  | 'library'
  | 'tasks'
  | 'dataEntry'
  | 'credentials'
  | 'roles'
  | 'reports'
  | 'audit'
  | 'settings';

const INITIAL_STUDENTS = [
  { id: 's1', name: 'Abdullayev Sardor', cells: ['5', '4', '5', '5', ''] },
  { id: 's2', name: 'Ergasheva Madina', cells: ['5', '5', '4', '5', '5'] },
  { id: 's3', name: 'Hasanov Bobur', cells: ['3', '3', '4', '3', ''] },
  { id: 's4', name: 'Ismoilova Zarina', cells: ['5', '4', '5', '4', '5'] },
  { id: 's5', name: 'Karimova Sevara', cells: ['5', '5', '4', '5', '5'] },
  { id: 's6', name: 'Mirzayev Otabek', cells: ['4', '5', '5', '5', '4'] },
  { id: 's7', name: 'Nazarova Nilufar', cells: ['4', '4', 'K', '4', ''] },
  { id: 's8', name: "Toshpo'latov Jahongir", cells: ['4', 'N', '4', '4', ''] },
];

const todayIso = () => new Date().toISOString().slice(0, 10);

const JOURNAL_DATES = [
  { label: '16.12', iso: '2026-12-16', time: '08:30', locked: true },
  { label: '18.12', iso: '2026-12-18', time: '10:00', locked: true },
  { label: '21.12', iso: '2026-12-21', time: '11:30', locked: true },
  { label: '24.12', iso: '2026-12-24', time: '09:15', locked: true },
  { label: 'Bugun', iso: todayIso(), time: '10:00', locked: false },
];

const DAYS = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma'];

const SAMPLE_TIMETABLE = [
  { slot: 1, time: '08:30–09:10', subject: 'Matematika', teacher: 'Alieva Dilnoza', room: '203' },
  { slot: 2, time: '09:15–09:55', subject: 'Ingliz tili', teacher: 'Rahimov Jasur', room: '203' },
  { slot: 3, time: '10:00–10:40', subject: 'Ona tili', teacher: 'Yusupova Nargiza', room: '203' },
  { slot: 4, time: '10:45–11:25', subject: 'Informatika', teacher: 'Qosimov Timur', room: '101' },
  { slot: 5, time: '11:30–12:10', subject: 'Tarix', teacher: 'Sobirov Anvar', room: '203' },
  { slot: 6, time: '12:10–12:50', subject: 'Tushlik', teacher: '', room: 'Oshxona', isLunch: true },
  { slot: 7, time: '12:55–13:35', subject: 'Tabiiy fanlar', teacher: 'Hakimova Lola', room: '203' },
];

const DEFAULT_BELL_SLOTS: Array<{ slot: number; start: string; end: string }> = [
  { slot: 1, start: '08:30', end: '09:10' },
  { slot: 2, start: '09:15', end: '09:55' },
  { slot: 3, start: '10:00', end: '10:40' },
  { slot: 4, start: '10:45', end: '11:25' },
  { slot: 5, start: '11:30', end: '12:10' },
  { slot: 6, start: '12:10', end: '12:50' },
  { slot: 7, start: '12:55', end: '13:35' },
  { slot: 8, start: '13:40', end: '14:20' },
  { slot: 9, start: '14:25', end: '15:05' },
];

function getCurrentBellSlot(): string {
  const tashkent = new Date(Date.now() + 5 * 3600000);
  const mins = tashkent.getUTCHours() * 60 + tashkent.getUTCMinutes();
  for (const s of DEFAULT_BELL_SLOTS) {
    const [sh, sm] = s.start.split(':').map(Number);
    const [eh, em] = s.end.split(':').map(Number);
    const startM = sh * 60 + sm;
    const endM = eh * 60 + em;
    if (mins >= startM && mins <= endM) {
      return s.slot === 6
        ? `Tushlik · ${s.start}–${s.end}`
        : `${s.slot}-dars · ${s.start}–${s.end} (${endM - mins} daq)`;
    }
  }
  const hh = String(tashkent.getUTCHours()).padStart(2, '0');
  const mm = String(tashkent.getUTCMinutes()).padStart(2, '0');
  return `Toshkent · ${hh}:${mm}`;
}

const DEMO_DASHBOARD: DashboardData = {
  studentCount: 684,
  classCount: 29,
  teacherCount: 64,
  attendancePercent: 96.6,
  averageGrade: 4.35,
  qualityPercent: 85.4,
  otmPercent: 72.8,
  attendanceBreakdown: {
    present: 5513,
    late: 119,
    excused: 82,
    absent: 114,
  },
  classAverages: [
    { classId: 'c-5a', className: '5-A', gradeLevel: 5, studentCount: 24, averageGrade: 4.48, qualityPercent: 91.7, otmPercent: 78.4, gradeCount: 168 },
    { classId: 'c-1a', className: '1-A', gradeLevel: 1, studentCount: 22, averageGrade: 4.25, qualityPercent: 86.4, otmPercent: 73.1, gradeCount: 132 },
    { classId: 'c-5b', className: '5-B', gradeLevel: 5, studentCount: 24, averageGrade: 4.12, qualityPercent: 82.0, otmPercent: 69.5, gradeCount: 154 },
    { classId: 'c-6a', className: '6-A', gradeLevel: 6, studentCount: 23, averageGrade: 4.04, qualityPercent: 79.3, otmPercent: 67.2, gradeCount: 141 },
  ],
  gradeDistribution: {
    total: 1675,
    buckets: [
      { grade: 5, count: 460, percent: 27 },
      { grade: 4, count: 881, percent: 53 },
      { grade: 3, count: 330, percent: 20 },
      { grade: 2, count: 4, percent: 0 },
    ],
  },
  dailyAttendance: [
    { date: '2026-12-10', label: '10.12', percent: 95.8, total: 640 },
    { date: '2026-12-11', label: '11.12', percent: 97.1, total: 640 },
    { date: '2026-12-12', label: '12.12', percent: 94.9, total: 638 },
    { date: '2026-12-15', label: '15.12', percent: 96.4, total: 642 },
    { date: '2026-12-16', label: '16.12', percent: 97.8, total: 642 },
    { date: '2026-12-17', label: '17.12', percent: 95.2, total: 641 },
    { date: '2026-12-18', label: '18.12', percent: 96.9, total: 640 },
    { date: '2026-12-19', label: '19.12', percent: 98.1, total: 640 },
    { date: '2026-12-22', label: '22.12', percent: 96.6, total: 642 },
  ],
  todayDayOfWeek: 1,
  todayLessons: [
    { id: 'tl1', slotNumber: 1, startTime: '08:30', endTime: '09:10', className: '5-A', subject: 'Matematika', teacher: 'Alieva Dilnoza', room: '203' },
    { id: 'tl2', slotNumber: 2, startTime: '09:15', endTime: '09:55', className: '5-A', subject: 'Ingliz tili', teacher: 'Rahimov Jasur', room: '203' },
    { id: 'tl3', slotNumber: 3, startTime: '10:00', endTime: '10:40', className: '5-A', subject: 'Ona tili', teacher: 'Yusupova Nargiza', room: '203' },
    { id: 'tl4', slotNumber: 4, startTime: '10:45', endTime: '11:25', className: '5-A', subject: 'Informatika', teacher: 'Qosimov Timur', room: '101' },
    { id: 'tl5', slotNumber: 5, startTime: '11:30', endTime: '12:10', className: '5-A', subject: 'Tarix', teacher: 'Sobirov Anvar', room: '203' },
  ],
  actionCenter: {
    turnstileNotInClassCount: 1,
    turnstileAlerts: [{ fullName: "Toshpo'latov Jahongir", className: '5-A' }],
    debtorsCount: 2,
    totalDebtUzs: 6400000,
    pendingAdmissionsCount: 3,
    kitchenShortagesCount: 1,
    topKitchenShortage: { name: 'Guruch', diff: -15.2, unit: 'kg' },
    openTasksCount: 3,
  },
};

function mapPrimaryRole(roles: string[]): RoleKey {
  if (roles.includes('super_admin') || roles.includes('deputy')) return 'super_admin';
  if (roles.includes('teacher')) return 'teacher';
  if (roles.includes('parent')) return 'parent';
  if (roles.includes('student')) return 'student';
  return 'super_admin';
}

export function MaktabPortal() {
  const [sessionUser, setSessionUser] = useState<StoredUser | null>(null);
  const [isLive, setIsLive] = useState(false);

  const [role, setRole] = useState<RoleKey>('super_admin');
  const [locale, setLocale] = useState<Locale>('uz-Latn');
  const [theme, setTheme] = useState<ThemeMode>('system');
  const [tab, setTab] = useState<TabKey>('dashboard');

  // Executive pilot helpers (Live Bell + Ctrl+K Command Palette)
  const [bellLabel, setBellLabel] = useState<string>('');
  const [cmdQuery, setCmdQuery] = useState('');
  const cmdDialogRef = useRef<HTMLDialogElement | null>(null);

  // Dashboard live KPIs & executive analytics
  const [dashStats, setDashStats] = useState<DashboardData>(DEMO_DASHBOARD);

  // Classes & Subjects (for live Journal & Homework)
  const [liveClassId, setLiveClassId] = useState<string>('');
  const [liveSubjectId, setLiveSubjectId] = useState<string>('');
  const [liveLessonId, setLiveLessonId] = useState<string>('');

  // Interactive Gradebook state
  const [rows, setRows] = useState(INITIAL_STUDENTS);
  const [savedMsg, setSavedMsg] = useState('');
  const [gridErr, setGridErr] = useState('');

  // Interactive Attendance state
  const [attMap, setAttMap] = useState<Record<string, 'PRESENT' | 'LATE' | 'ABSENT'>>({
    s1: 'PRESENT',
    s2: 'PRESENT',
    s3: 'PRESENT',
    s4: 'PRESENT',
    s5: 'PRESENT',
    s6: 'PRESENT',
    s7: 'LATE',
    s8: 'ABSENT',
  });
  const [attSaved, setAttSaved] = useState('');

  // Homework state
  const [homeworks, setHomeworks] = useState([
    { id: 'h1', title: "Kasrlarni qo'shish, 124–128-mashqlar", subject: 'Matematika', cls: '5-A', due: '30.12.2026', done: 11, total: 14, tier: 'Barcha' },
    { id: 'h2', title: '"Bahor" mavzusida insho', subject: 'Ona tili', cls: '5-A', due: '31.12.2026', done: 6, total: 14, tier: 'Barcha' },
    { id: 'h3', title: 'Chiziqli tenglamalar (Yuqori daraja)', subject: 'Matematika', cls: '5-A', due: '02.01.2027', done: 4, total: 6, tier: 'Yuqori (4.5+)' },
  ]);
  const [newHwTitle, setNewHwTitle] = useState('');
  const [newHwTier, setNewHwTier] = useState('Barcha');

  // Notes & Gifts state
  const [notes, setNotes] = useState([
    { id: 'n1', pts: '+5', text: 'Darsda faol qatnashdi', student: 'Karimova Sevara · 5-A', positive: true },
    { id: 'n2', pts: '+3', text: "Do'stiga yordam berdi", student: 'Karimova Sevara · 5-A', positive: true },
    { id: 'n3', pts: '+5', text: "Vazifani a'lo bajardi", student: 'Karimov Amir · 1-A', positive: true },
    { id: 'n4', pts: '-1', text: 'Darsda telefon ishlatdi', student: 'Hasanov Bobur · 5-A', positive: false },
  ]);
  const [gifts, setGifts] = useState([
    { id: 'g1', name: 'Maktab ruchkasi', cost: 10, stock: 40 },
    { id: 'g2', name: 'Bloknot', cost: 15, stock: 25 },
    { id: 'g3', name: 'Kinoga chipta', cost: 40, stock: 8 },
    { id: 'g4', name: 'Bir kunlik sayohat', cost: 90, stock: 5 },
  ]);
  const [giftMsg, setGiftMsg] = useState('');

  // Kids Mode state
  const [kidsData, setKidsData] = useState({
    fullName: 'Karimov Amir',
    className: '1-A',
    totalStars: 13,
    nextBadgeStarsRemaining: 2,
    badges: ['Kitobxon', "Yaxshi do'st", 'Rassom', '10 ta yulduz'],
    certificates: [
      { id: 'c1', title: 'Eng faol kitobxon', subtitle: 'Noyabr 2026' },
      { id: 'c2', title: "Matematika bellashuvi (2-o'rin)", subtitle: 'Oktabr 2026' },
    ],
    positiveNotes: [
      { id: 'pn1', title: "Vazifani a'lo bajardi", points: 5 },
      { id: 'pn2', title: "Chiroyli o'qidi", points: 3 },
    ],
  });

  // Timetable state
  const [timetableSlots, setTimetableSlots] = useState<
    Array<{ dayOfWeek: number; slotNumber: number; startTime: string; endTime: string; subject: string; teacher: string; room: string }>
  >([]);

  // Hydrate auth session on mount
  useEffect(() => {
    const token = getStoredToken();
    const user = getStoredUser();
    if (!token || !user) return;
    setSessionUser(user);
    setRole(mapPrimaryRole(user.roles));
    if (user.locale && user.locale in DICTIONARIES) {
      setLocale(user.locale as Locale);
    }
    setIsLive(true);
  }, []);

  // Executive pilot: Live Bell Tashkent clock & Ctrl+K / Cmd+K quick navigation
  useEffect(() => {
    setBellLabel(getCurrentBellSlot());
    const id = setInterval(() => setBellLabel(getCurrentBellSlot()), 60000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (role !== 'super_admin') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdQuery('');
        const dlg = cmdDialogRef.current;
        if (dlg && !dlg.open) dlg.showModal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [role]);

  // Load live data when connected to API
  useEffect(() => {
    if (!isLive) return;
    let cancelled = false;

    const loadAll = async () => {
      try {
        const dash = await api.academic.dashboard();
        if (!cancelled) setDashStats(dash);

        const [classes, subjects, hwList, notesList, giftList, tt] = await Promise.all([
          api.academic.classes(),
          api.academic.subjects(),
          api.journal.homework(),
          api.journal.notes(),
          api.journal.gifts(),
          api.academic.timetable(),
        ]);

        if (cancelled) return;

        const targetClass = classes.find((c) => c.name === '5-A') ?? classes[0];
        const targetSubj = subjects.find((s) => s.nameUzLatn === 'Matematika') ?? subjects[0];
        if (targetClass) setLiveClassId(targetClass.id);
        if (targetSubj) setLiveSubjectId(targetSubj.id);

        if (hwList.length > 0) {
          setHomeworks(
            hwList.map((h) => ({
              id: h.id,
              title: h.title,
              subject: h.subject.nameUzLatn,
              cls: h.schoolClass.name,
              due: new Date(h.dueDate).toLocaleDateString('uz-UZ'),
              done: h.submissions.filter((s) => s.status !== 'PENDING').length,
              total: Math.max(1, h.submissions.length),
              tier: h.targetTier || 'Barcha',
            })),
          );
        }

        if (notesList.length > 0) {
          setNotes(
            notesList.map((n) => ({
              id: n.id,
              pts: n.points >= 0 ? `+${n.points}` : String(n.points),
              text: n.title,
              student: `${n.student.user.lastName} ${n.student.user.firstName} · ${n.student.schoolClass?.name ?? ''}`,
              positive: n.isPositive,
            })),
          );
        }

        if (giftList.length > 0) {
          setGifts(giftList.map((g) => ({ id: g.id, name: g.name, cost: g.pointsCost, stock: g.stock })));
        }

        if (tt.length > 0) {
          setTimetableSlots(
            tt.map((s) => ({
              dayOfWeek: s.dayOfWeek,
              slotNumber: s.slotNumber,
              startTime: s.startTime,
              endTime: s.endTime,
              subject: s.subject.nameUzLatn,
              teacher: `${s.teacher.lastName} ${s.teacher.firstName}`,
              room: s.room?.name ?? '',
            })),
          );
        }

        // Daily lessons for attendance
        try {
          const lessons = await api.journal.lessons(todayIso());
          if (!cancelled && lessons[0]) {
            setLiveLessonId(lessons[0].lessonInstanceId);
          }
        } catch {
          // ignore if none scheduled for weekend
        }

        // Live gradebook grid
        if (targetClass && targetSubj) {
          const grid = await api.journal.grid(targetClass.id, targetSubj.id);
          if (!cancelled && grid.students.length > 0) {
            setRows(
              grid.students.map((st) => {
                const stGrades = grid.grades.filter((g) => g.studentId === st.id);
                const latestVal = stGrades.length ? String(stGrades[stGrades.length - 1].value) : '';
                return {
                  id: st.id,
                  name: `${st.user.lastName} ${st.user.firstName}`,
                  cells: ['5', '4', '5', '4', latestVal],
                };
              }),
            );
          }
        }

        // Live Kids Mode screen (positive-only notes)
        try {
          const kids = await api.journal.kidsScreen();
          if (!cancelled) {
            setKidsData({
              fullName: kids.student.fullName,
              className: kids.student.className,
              totalStars: kids.totalStars,
              nextBadgeStarsRemaining: kids.nextBadgeStarsRemaining,
              badges: kids.badgesUnlocked,
              certificates: kids.certificates.map((c) => ({
                id: c.id,
                title: c.title,
                subtitle: c.subtitle ?? '',
              })),
              positiveNotes: kids.positiveNotes.map((n) => ({
                id: n.id,
                title: n.title,
                points: n.points,
              })),
            });
          }
        } catch {
          // ignore if no 0-4 student exists
        }
      } catch {
        // Gracefully remain usable with fallback values
      }
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [isLive]);

  const t = DICTIONARIES[locale];

  const applyTheme = (next: ThemeMode) => {
    setTheme(next);
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', next === 'system' ? 'light dark' : next);
    }
    try {
      if (next === 'system') localStorage.removeItem('color-scheme');
      else localStorage.setItem('color-scheme', next);
    } catch {
      // ignore storage errors
    }
    if (isLive) {
      void api.auth.updatePreferences({ theme: next }).catch(() => {});
    }
  };

  const applyLocale = (next: Locale) => {
    setLocale(next);
    if (isLive) {
      void api.auth.updatePreferences({ locale: next }).catch(() => {});
    }
  };

  const allNumericGrades = useMemo(() => {
    return rows.flatMap((r) =>
      r.cells.map((c) => Number(c)).filter((n) => !Number.isNaN(n) && n >= 2 && n <= 5),
    );
  }, [rows]);

  const metrics = useMemo(() => calculateUzbekSchoolMetrics(allNumericGrades), [allNumericGrades]);

  const updateCell = async (rowIdx: number, colIdx: number, val: string) => {
    const col = JOURNAL_DATES[colIdx];
    if (col.locked && role !== 'super_admin') {
      setGridErr("O'tgan kun jurnali 00:00 da qulflangan");
      setTimeout(() => setGridErr(''), 2000);
      return;
    }

    setGridErr('');
    const targetRow = rows[rowIdx];
    setRows((prev) =>
      prev.map((r, ri) =>
        ri === rowIdx ? { ...r, cells: r.cells.map((c, ci) => (ci === colIdx ? val : c)) } : r,
      ),
    );

    if (isLive && liveSubjectId && ['2', '3', '4', '5', ''].includes(val)) {
      try {
        await api.journal.upsertGrade({
          studentId: targetRow.id,
          subjectId: liveSubjectId,
          date: col.iso,
          value: val === '' ? null : Number(val),
        });
        setSavedMsg(`${t.journal.saved} (API)`);
      } catch (e) {
        setGridErr(e instanceof Error ? e.message : 'Saqlashda xato');
        return;
      }
    } else {
      setSavedMsg(t.journal.saved);
    }
    setTimeout(() => setSavedMsg(''), 1500);
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    rowIdx: number,
    colIdx: number,
  ) => {
    const key = e.key.toUpperCase();
    if (['5', '4', '3', '2', 'N', 'S', 'K'].includes(key)) {
      e.preventDefault();
      void updateCell(rowIdx, colIdx, key);
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      void updateCell(rowIdx, colIdx, '');
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      const nextR =
        e.key === 'ArrowUp' ? Math.max(0, rowIdx - 1) : e.key === 'ArrowDown' ? Math.min(rows.length - 1, rowIdx + 1) : rowIdx;
      const nextC =
        e.key === 'ArrowLeft' ? Math.max(0, colIdx - 1) : e.key === 'ArrowRight' ? Math.min(JOURNAL_DATES.length - 1, colIdx + 1) : colIdx;
      document.getElementById(`cell-${nextR}-${nextC}`)?.focus();
    }
  };

  const handleSignOut = () => {
    clearSession();
    setSessionUser(null);
    setIsLive(false);
    setRole('super_admin');
    setTab('dashboard');
  };

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode; roles: RoleKey[] }> = [
    { key: 'dashboard', label: t.nav.dashboard, icon: <Home size={18} />, roles: ['super_admin', 'teacher', 'parent', 'student'] },
    { key: 'journal', label: t.nav.journal, icon: <BookOpen size={18} />, roles: ['super_admin', 'teacher'] },
    { key: 'attendance', label: t.nav.attendance, icon: <CheckSquare size={18} />, roles: ['super_admin', 'teacher'] },
    { key: 'homework', label: t.nav.homework, icon: <ClipboardList size={18} />, roles: ['super_admin', 'teacher', 'parent', 'student'] },
    { key: 'timetable', label: t.nav.timetable, icon: <Calendar size={18} />, roles: ['super_admin', 'teacher', 'parent', 'student'] },
    { key: 'autoTimetable', label: t.nav.autoTimetable, icon: <Wand2 size={18} />, roles: ['super_admin'] },
    { key: 'lms', label: t.nav.lms, icon: <GraduationCap size={18} />, roles: ['super_admin', 'teacher', 'parent', 'student'] },
    { key: 'notes', label: t.nav.notes, icon: <Sparkles size={18} />, roles: ['super_admin', 'teacher', 'parent', 'student'] },
    { key: 'kidsMode', label: t.nav.kidsMode, icon: <Star size={18} />, roles: ['parent', 'student'] },
    { key: 'finance', label: t.nav.finance, icon: <Wallet size={18} />, roles: ['super_admin', 'parent'] },
    { key: 'admissions', label: t.nav.admissions, icon: <UserPlus size={18} />, roles: ['super_admin'] },
    { key: 'hr', label: t.nav.hr, icon: <Briefcase size={18} />, roles: ['super_admin', 'teacher'] },
    { key: 'turnstile', label: t.nav.turnstile, icon: <DoorOpen size={18} />, roles: ['super_admin', 'teacher'] },
    { key: 'kitchenWarehouse', label: t.nav.kitchenWarehouse, icon: <Utensils size={18} />, roles: ['super_admin'] },
    { key: 'library', label: t.nav.library, icon: <BookMarked size={18} />, roles: ['super_admin', 'teacher', 'student'] },
    { key: 'tasks', label: t.nav.tasks, icon: <ListTodo size={18} />, roles: ['super_admin'] },
    { key: 'reports', label: t.nav.reports, icon: <FileBarChart2 size={18} />, roles: ['super_admin', 'teacher', 'parent'] },
    { key: 'dataEntry', label: t.nav.dataEntry, icon: <Database size={18} />, roles: ['super_admin'] },
    { key: 'credentials', label: t.nav.credentials, icon: <KeyRound size={18} />, roles: ['super_admin', 'teacher'] },
    { key: 'roles', label: t.nav.roles, icon: <Shield size={18} />, roles: ['super_admin'] },
    { key: 'audit', label: t.nav.audit, icon: <History size={18} />, roles: ['super_admin'] },
    { key: 'settings', label: t.nav.settings, icon: <Settings size={18} />, roles: ['super_admin', 'teacher', 'parent', 'student'] },
  ];

  const visibleNav = navItems.filter((item) => item.roles.includes(role));

  const userDisplayName = sessionUser
    ? `${sessionUser.firstName} ${sessionUser.lastName}`
    : {
        super_admin: 'Anvar Karimov',
        teacher: 'Dilnoza Alieva',
        parent: 'Nodira Karimova',
        student: 'Sevara Karimova (5-A)',
      }[role];

  const legacySidebar = (
      <aside className="sidebar" aria-label="Asosiy menyu">
        <div className="brand">
          <span className="brand-mark">M</span>
          <div>
            <div>{t.appName}</div>
            <div style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-muted)' }}>
              ERP + LMS SaaS
            </div>
          </div>
        </div>

        {visibleNav.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`nav-btn ${tab === item.key ? 'active' : ''}`}
            onClick={() => setTab(item.key)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}

        <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Link href="/tg" className="nav-btn" style={{ textDecoration: 'none' }}>
            <Send size={18} />
            <span>{t.nav.tgMiniApp}</span>
          </Link>
          {isLive ? (
            <button type="button" className="nav-btn" onClick={handleSignOut}>
              <LogOut size={18} />
              <span>{t.auth.signOut}</span>
            </button>
          ) : (
            <Link href="/login" className="nav-btn" style={{ textDecoration: 'none' }}>
              <LogIn size={18} />
              <span>{t.auth.signIn}</span>
            </Link>
          )}
        </div>
      </aside>
  );

  const legacyHeader = (
        <header className="role-banner">
          <div>
            <div className="role-banner-sub" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span>{t.roleNames[role]} · {sessionUser?.school?.name || t.common.demoBanner}</span>
              <span className="status-pill">
                <span className={`status-dot ${isLive ? '' : 'offline'}`} />
                {isLive ? t.auth.liveApi : t.auth.offlineDemo}
              </span>
            </div>
            <h1>
              {t.greeting}, {userDisplayName}
            </h1>
          </div>

          <div className="toolbar-controls">
            {!isLive && (
              <select
                aria-label="Rolni tanlash"
                className="chip-select"
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value as RoleKey;
                  setRole(nextRole);
                  setTab('dashboard');
                }}
              >
                <option value="super_admin">{t.roleNames.super_admin}</option>
                <option value="teacher">{t.roleNames.teacher}</option>
                <option value="parent">{t.roleNames.parent}</option>
                <option value="student">{t.roleNames.student}</option>
              </select>
            )}

            <select
              aria-label="Tilni tanlash"
              className="chip-select"
              value={locale}
              onChange={(e) => applyLocale(e.target.value as Locale)}
            >
              <option value="uz-Latn">O&apos;zbekcha</option>
              <option value="uz-Cyrl">Ўзбекча</option>
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>

            <button
              type="button"
              className="icon-btn"
              aria-label="Mavzuni almashtirish"
              onClick={() => applyTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            {!isLive && (
              <Link
                href="/login"
                className="chip-select"
                style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <LogIn size={14} />
                <span>{t.auth.signIn}</span>
              </Link>
            )}
          </div>
        </header>
  );

  const legacyDashboard = (
          <>
            <section className="kpi-grid">
              <div className="card">
                <div className="kpi-value">{isLive ? dashStats.studentCount : 684}</div>
                <div className="kpi-label">{t.kpi.students}</div>
              </div>
              <div className="card">
                <div className="kpi-value">{isLive ? dashStats.classCount : 29}</div>
                <div className="kpi-label">{t.kpi.classes}</div>
              </div>
              <div className="card">
                <div className="kpi-value">{isLive ? dashStats.attendancePercent : 96.6}%</div>
                <div className="kpi-label">{t.kpi.attendance30}</div>
              </div>
              <div className="card">
                <div className="kpi-value">{isLive ? dashStats.averageGrade : metrics.average}</div>
                <div className="kpi-label">{t.kpi.avgGrade30}</div>
              </div>
              <div className="card">
                <div className="kpi-value">{isLive ? dashStats.qualityPercent : metrics.qualityPercent}%</div>
                <div className="kpi-label">{t.kpi.quality}</div>
              </div>
              <div className="card">
                <div className="kpi-value">{isLive ? dashStats.otmPercent : metrics.otmPercent}%</div>
                <div className="kpi-label">{t.kpi.otm}</div>
              </div>
            </section>

            <section className="two-col">
              <div className="card">
                <h2 style={{ fontSize: '1.05rem', marginBottom: 12 }}>{t.common.todayLessons}</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {(timetableSlots.length > 0 ? timetableSlots.slice(0, 5).map((s) => ({
                    slot: s.slotNumber,
                    time: `${s.startTime}–${s.endTime}`,
                    subject: s.subject,
                    teacher: s.teacher,
                    room: s.room,
                  })) : SAMPLE_TIMETABLE.slice(0, 5)).map((item) => (
                    <div key={`${item.slot}-${item.subject}`} className="lesson-pill">
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                        <span>{item.slot}. {item.subject}</span>
                        <span className="badge badge-blue">{item.time}</span>
                      </div>
                      <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {item.teacher} {item.room ? `· ${item.room}-xona` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card">
                <h2 style={{ fontSize: '1.05rem', marginBottom: 12 }}>
                  {role === 'parent' ? 'Farzandlar holati' : "Sinflar kesimida o'rtacha baho"}
                </h2>
                {role === 'parent' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {(sessionUser?.children?.length
                      ? sessionUser.children
                      : [
                          { id: 'c1', firstName: 'Sevara', lastName: 'Karimova', className: '5-A', gradeLevel: 5, totalStars: 0, lifetimePoints: 24 },
                          { id: 'c2', firstName: 'Amir', lastName: 'Karimov', className: '1-A', gradeLevel: 1, totalStars: 13, lifetimePoints: 13 },
                        ]
                    ).map((child) => (
                      <div key={child.id} className="lesson-pill">
                        <div style={{ fontWeight: 700 }}>{child.lastName} {child.firstName} ({child.className})</div>
                        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                          {child.gradeLevel <= 4 ? `${child.totalStars} ${t.common.stars}` : `${child.lifetimePoints} ${t.common.points}`}
                        </div>
                      </div>
                    ))}
                    <div className="badge badge-green" style={{ alignSelf: 'flex-start' }}>
                      {t.common.noDebt}
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {[
                      { cls: '5-A', avg: 4.48, pct: 89 },
                      { cls: '1-A', avg: 4.25, pct: 85 },
                      { cls: '5-B', avg: 4.12, pct: 82 },
                      { cls: '6-A', avg: 4.04, pct: 80 },
                    ].map((row) => (
                      <div key={row.cls}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', marginBottom: 4 }}>
                          <strong>{row.cls}</strong>
                          <span>{row.avg}</span>
                        </div>
                        <div style={{ height: 8, background: 'var(--surface-muted)', borderRadius: 999, overflow: 'hidden' }}>
                          <div style={{ width: `${row.pct}%`, height: '100%', background: 'var(--role-header)', borderRadius: 999 }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
  );

  const tabPanels = (
    <>
        {/* CLASS GRADEBOOK (JOURNAL) TAB */}
        {tab === 'journal' && (
          <section className="card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <div>
                <h2 style={{ fontSize: '1.15rem' }}>{t.journal.title} · 5-A · Matematika</h2>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 4 }}>{t.journal.hint}</p>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {savedMsg && <span className="badge badge-green">{savedMsg}</span>}
                {gridErr && <span className="badge badge-red">{gridErr}</span>}
                <span className="badge badge-blue">
                  {t.kpi.otm}: {metrics.otmPercent}%
                </span>
              </div>
            </div>

            <div tabIndex={0} role="region" aria-label={t.journal.title} className="table-wrapper">
              <table className="grade-table">
                <thead>
                  <tr>
                    <th>{t.journal.student}</th>
                    {JOURNAL_DATES.map((d) => (
                      <th key={d.label}>
                        <div>{d.label}</div>
                        <div style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          {d.time}
                          {d.locked && <Lock size={11} aria-label={t.journal.locked} />}
                        </div>
                      </th>
                    ))}
                    <th>{t.journal.avg}</th>
                    <th>{`${t.journal.absent}·${t.journal.excused}·${t.journal.late}`}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((student, rIdx) => {
                    const nums = student.cells.map((c) => Number(c)).filter((n) => !Number.isNaN(n) && n >= 2);
                    const avg = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2) : '—';
                    const nb = student.cells.filter((c) => c === 'N').length;
                    const sb = student.cells.filter((c) => c === 'S').length;
                    const k = student.cells.filter((c) => c === 'K').length;

                    return (
                      <tr key={student.id}>
                        <th>{rIdx + 1}. {student.name}</th>
                        {student.cells.map((val, cIdx) => {
                          const cls =
                            val === '5' ? 'g5' :
                            val === '4' ? 'g4' :
                            val === '3' ? 'g3' :
                            val === '2' ? 'g2' :
                            val === 'N' ? 'att-n' :
                            val === 'S' ? 'att-s' :
                            val === 'K' ? 'att-k' : '';
                          return (
                            <td key={cIdx}>
                              <button
                                id={`cell-${rIdx}-${cIdx}`}
                                type="button"
                                className={`grade-cell-btn ${cls}`}
                                onKeyDown={(e) => handleCellKeyDown(e, rIdx, cIdx)}
                                onClick={() => {
                                  const cycle = ['', '5', '4', '3', '2', 'N', 'S', 'K'];
                                  const next = cycle[(cycle.indexOf(val) + 1) % cycle.length];
                                  void updateCell(rIdx, cIdx, next);
                                }}
                                title={JOURNAL_DATES[cIdx].locked && role !== 'super_admin' ? t.journal.locked : 'Bosish yoki klaviatura (5/4/3/2/N/S/K)'}
                              >
                                {val === 'N' ? t.journal.absent : val === 'S' ? t.journal.excused : val === 'K' ? t.journal.late : val || '·'}
                              </button>
                            </td>
                          );
                        })}
                        <td><strong>{avg}</strong></td>
                        <td style={{ color: 'var(--text-muted)' }}>{nb} · {sb} · {k}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ATTENDANCE TAB */}
        {tab === 'attendance' && (
          <section className="card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <h2 style={{ fontSize: '1.15rem' }}>
                {t.nav.attendance} · 5-A · Matematika
              </h2>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {attSaved && <span className="badge badge-green">{attSaved}</span>}
                <button
                  type="button"
                  className="btn-primary"
                  onClick={async () => {
                    if (isLive && liveLessonId) {
                      try {
                        await api.journal.markAttendance({
                          lessonInstanceId: liveLessonId,
                          records: rows.map((st) => ({
                            studentId: st.id,
                            status: attMap[st.id] ?? 'PRESENT',
                          })),
                        });
                        setAttSaved('Davomat saqlandi (API)');
                      } catch (e) {
                        setAttSaved(e instanceof Error ? e.message : 'Xato');
                      }
                    } else {
                      setAttSaved('Davomat saqlandi (Demo)');
                    }
                    setTimeout(() => setAttSaved(''), 2000);
                  }}
                >
                  Saqlash
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {rows.map((st) => {
                const status = attMap[st.id] ?? 'PRESENT';
                return (
                  <div
                    key={st.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 14px',
                      borderRadius: 12,
                      background: 'var(--surface-muted)',
                    }}
                  >
                    <strong>{st.name}</strong>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {(['PRESENT', 'LATE', 'ABSENT'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          className={`btn-secondary ${status === s ? 'active' : ''}`}
                          onClick={() => setAttMap((m) => ({ ...m, [st.id]: s }))}
                        >
                          {s === 'PRESENT' ? 'Bor' : s === 'LATE' ? 'Kech' : "Yo'q"}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* HOMEWORK TAB */}
        {tab === 'homework' && (
          <section className="two-col">
            <div className="card">
              <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>{t.nav.homework}</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {homeworks.map((hw) => (
                  <div key={hw.id} className="lesson-pill">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong>{hw.title}</strong>
                      <span className="badge badge-orange">{hw.done}/{hw.total}</span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {hw.cls} · {hw.subject} · Muddat: {hw.due} · Maqsad: {hw.tier}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {(role === 'super_admin' || role === 'teacher') && (
              <div className="card">
                <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>Yangi vazifa (Differensial)</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Vazifa mavzusi..."
                    value={newHwTitle}
                    onChange={(e) => setNewHwTitle(e.target.value)}
                  />
                  <select
                    className="select-input"
                    value={newHwTier}
                    onChange={(e) => setNewHwTier(e.target.value)}
                  >
                    <option value="Barcha">Butun sinf (5-A)</option>
                    <option value="Yuqori (4.5+)">O&apos;zlashtirish: Yuqori (4.5+)</option>
                    <option value="O'rta (3.5–4.4)">O&apos;zlashtirish: O&apos;rta (3.5–4.4)</option>
                    <option value="Yordam kerak (<3.5)">O&apos;zlashtirish: Yordam kerak (&lt;3.5)</option>
                  </select>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={async () => {
                      if (!newHwTitle.trim()) return;
                      if (isLive && liveClassId && liveSubjectId) {
                        try {
                          await api.journal.createHomework({
                            classId: liveClassId,
                            subjectId: liveSubjectId,
                            title: newHwTitle.trim(),
                            dueDate: new Date(Date.now() + 3 * 86400000).toISOString(),
                            targetMode: newHwTier === 'Barcha' ? 'CLASS' : 'TIER',
                            targetTier: newHwTier === 'Barcha' ? undefined : newHwTier,
                            telegramReminder: true,
                          });
                        } catch {
                          // fallback below
                        }
                      }
                      setHomeworks((prev) => [
                        {
                          id: `h-${Date.now()}`,
                          title: newHwTitle.trim(),
                          subject: 'Matematika',
                          cls: '5-A',
                          due: '05.01.2027',
                          done: 0,
                          total: 14,
                          tier: newHwTier,
                        },
                        ...prev,
                      ]);
                      setNewHwTitle('');
                    }}
                  >
                    + Vazifani berish (Telegram eslatma bilan)
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* TIMETABLE TAB */}
        {tab === 'timetable' && (
          <section className="card">
            <h2 style={{ fontSize: '1.15rem', marginBottom: 14 }}>{t.nav.timetable} · 5-A</h2>
            <div className="timetable-grid">
              {DAYS.map((day, idx) => {
                const dayNum = idx + 1;
                const liveForDay = timetableSlots.filter((s) => s.dayOfWeek === dayNum);
                return (
                  <div key={day} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <h3 style={{ fontSize: '0.95rem', paddingBottom: 4, borderBottom: '1px solid var(--border)' }}>{day}</h3>
                    {liveForDay.length > 0
                      ? liveForDay.map((slot) => (
                          <div key={`${day}-${slot.slotNumber}`} className="lesson-pill">
                            <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{slot.slotNumber}. {slot.subject}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {slot.startTime}–{slot.endTime} {slot.room ? `· ${slot.room}` : ''}
                            </div>
                          </div>
                        ))
                      : SAMPLE_TIMETABLE.map((slot) => (
                          <div key={`${day}-${slot.slot}`} className={`lesson-pill ${slot.isLunch ? 'lunch' : ''}`}>
                            <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>
                              {slot.isLunch ? t.common.lunch : `${slot.slot}. ${slot.subject}`}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {slot.time} {slot.room ? `· ${slot.room}` : ''}
                            </div>
                          </div>
                        ))}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* BEHAVIOR NOTES & GIFT SHOP TAB */}
        {tab === 'notes' && (
          <section className="two-col">
            <div className="card">
              <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>{t.nav.notes}</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {notes.map((n) => (
                  <div key={n.id} className="lesson-pill" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <strong>{n.text}</strong>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{n.student}</div>
                    </div>
                    <span className={`badge ${n.positive ? 'badge-green' : 'badge-red'}`}>{n.pts}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>Sovg&apos;alar do&apos;koni</h2>
              {giftMsg && <div className="alert-box alert-info" style={{ marginBottom: 10 }}>{giftMsg}</div>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {gifts.map((g) => (
                  <div key={g.id} className="lesson-pill" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div>
                      <strong>{g.name}</strong>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Qoldi: {g.stock}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span className="badge badge-orange">{g.cost} {t.common.points}</span>
                      {(role === 'student' || role === 'super_admin') && (
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                          onClick={async () => {
                            if (isLive) {
                              try {
                                await api.journal.redeemGift(g.id, sessionUser?.studentProfile?.id);
                                setGifts((prev) => prev.map((x) => (x.id === g.id ? { ...x, stock: Math.max(0, x.stock - 1) } : x)));
                                setGiftMsg(`"${g.name}" uchun so'rov yuborildi!`);
                              } catch (e) {
                                setGiftMsg(e instanceof Error ? e.message : 'Xato');
                              }
                            } else {
                              setGifts((prev) => prev.map((x) => (x.id === g.id ? { ...x, stock: Math.max(0, x.stock - 1) } : x)));
                              setGiftMsg(`Demo: "${g.name}" tanlandi (reyting o'zgarmaydi).`);
                            }
                          }}
                        >
                          Olish
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* KIDS MODE (0-4 GRADES) TAB */}
        {tab === 'kidsMode' && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="kids-hero">
              <div>
                <div style={{ fontSize: '0.85rem', opacity: 0.9 }}>{kidsData.className} · Faqat rag&apos;bat va yulduzlar</div>
                <h2 style={{ fontSize: '1.5rem' }}>Zo&apos;r, {kidsData.fullName}!</h2>
                <p style={{ marginTop: 4 }}>
                  5 ta yulduz = yangi nishon · Yana {kidsData.nextBadgeStarsRemaining} ta yulduz qoldi (Jami: {kidsData.totalStars})
                </p>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <Star key={i} size={30} fill={i <= (kidsData.totalStars % 5) ? '#ffffff' : 'transparent'} color="#ffffff" />
                ))}
              </div>
            </div>

            <div className="two-col">
              <div className="card">
                <h3 style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Award size={18} /> Sertifikatlarim
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {kidsData.certificates.map((cert) => (
                    <div key={cert.id} className="lesson-pill">
                      <strong>{cert.title}</strong>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{cert.subtitle} · PDF</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="card">
                <h3 style={{ marginBottom: 10 }}>Yutuqlarim va maqtovlar</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  {kidsData.badges.map((b) => (
                    <span key={b} className="badge badge-orange">{b}</span>
                  ))}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {kidsData.positiveNotes.map((pn) => (
                    <div key={pn.id} className="lesson-pill" style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <span>{pn.title}</span>
                      <span className="badge badge-green">+{pn.points}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* PHASE 2 & 3 TABS */}
        {tab === 'autoTimetable' && <AutoTimetableTab isLive={isLive} />}
        {tab === 'lms' && <LmsTab isLive={isLive} />}
        {tab === 'finance' && <FinanceTab isLive={isLive} />}
        {tab === 'admissions' && <AdmissionsTab isLive={isLive} />}
        {tab === 'hr' && <HrTab isLive={isLive} />}
        {tab === 'turnstile' && <TurnstileTab isLive={isLive} />}
        {tab === 'kitchenWarehouse' && <KitchenWarehouseTab isLive={isLive} />}
        {tab === 'library' && <LibraryTab isLive={isLive} />}
        {tab === 'tasks' && <TasksTab isLive={isLive} />}

        {/* REPORTS & O'TM TAB */}
        {tab === 'reports' && <ReportsTab isLive={isLive} />}

        {/* DATA ENTRY & CSV IMPORT TAB */}
        {tab === 'dataEntry' && <DataEntryTab isLive={isLive} />}

        {/* CREDENTIALS BULK GENERATOR TAB */}
        {tab === 'credentials' && <CredentialsTab isLive={isLive} />}

        {/* RBAC ROLES TAB */}
        {tab === 'roles' && <RolesTab isLive={isLive} />}

        {/* AUDIT LOG TAB */}
        {tab === 'audit' && <AuditLogTab isLive={isLive} />}

        {/* SETTINGS TAB */}
        {tab === 'settings' && (
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <h2 style={{ fontSize: '1.15rem' }}>{t.settings.title}</h2>

            <div>
              <div style={{ fontWeight: 600, marginBottom: 8 }}>{t.settings.language}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {(
                  [
                    ['uz-Latn', "O'zbekcha"],
                    ['uz-Cyrl', 'Ўзбекча'],
                    ['ru', 'Русский'],
                    ['en', 'English'],
                  ] as Array<[Locale, string]>
                ).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    className={`btn-secondary ${locale === code ? 'active' : ''}`}
                    onClick={() => applyLocale(code)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontWeight: 600, marginBottom: 8 }}>{t.settings.theme}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button type="button" className={`btn-secondary ${theme === 'light' ? 'active' : ''}`} onClick={() => applyTheme('light')}>
                  <Sun size={14} style={{ marginRight: 6 }} />{t.settings.light}
                </button>
                <button type="button" className={`btn-secondary ${theme === 'dark' ? 'active' : ''}`} onClick={() => applyTheme('dark')}>
                  <Moon size={14} style={{ marginRight: 6 }} />{t.settings.dark}
                </button>
                <button type="button" className={`btn-secondary ${theme === 'system' ? 'active' : ''}`} onClick={() => applyTheme('system')}>
                  <Monitor size={14} style={{ marginRight: 6 }} />{t.settings.system}
                </button>
              </div>
            </div>
          </section>
        )}
    </>
  );

  if (role === 'super_admin') {
    const execGroups: Array<{ label: string; keys: TabKey[] }> = [
      { label: 'Asosiy', keys: ['dashboard', 'reports'] },
      {
        label: 'Akademik',
        keys: ['journal', 'attendance', 'homework', 'timetable', 'autoTimetable', 'lms', 'notes'],
      },
      {
        label: 'Biznes va Xavfsizlik',
        keys: ['finance', 'admissions', 'hr', 'turnstile'],
      },
      {
        label: 'Operatsiyalar va Boshqaruv',
        keys: ['kitchenWarehouse', 'library', 'tasks', 'dataEntry', 'credentials', 'roles', 'audit', 'settings'],
      },
    ];

    const activeNavItem = visibleNav.find((n) => n.key === tab);
    const schoolDisplayName = sessionUser?.school?.name || 'MaktabOS Demo School';
    const initials = userDisplayName
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] || '')
      .join('')
      .toUpperCase() || 'RK';

    const filteredCmdItems = visibleNav.filter((item) =>
      item.label.toLowerCase().includes(cmdQuery.trim().toLowerCase()),
    );

    const openCmdPalette = () => {
      setCmdQuery('');
      const dlg = cmdDialogRef.current;
      if (dlg && !dlg.open) dlg.showModal();
    };

    const closeCmdPalette = () => {
      const dlg = cmdDialogRef.current;
      if (dlg?.open) dlg.close();
    };

    return (
      <div className="exec-shell" data-role="super_admin">
        {/* Compact Grouped Collapsible Sidebar */}
        <aside className="exec-sidebar" aria-label="Asosiy boshqaruv menyusi">
          <div className="exec-brand">
            <span className="exec-brand-mark">M</span>
            <div style={{ minWidth: 0 }}>
              <div className="exec-brand-title">{t.appName}</div>
              <div className="exec-brand-sub" title={schoolDisplayName}>
                {schoolDisplayName}
              </div>
            </div>
          </div>

          <nav className="exec-nav-scroll" aria-label="Bo'limlar">
            {execGroups.map((group) => {
              const items = group.keys
                .map((k) => visibleNav.find((n) => n.key === k))
                .filter((n): n is NonNullable<typeof n> => Boolean(n));
              if (items.length === 0) return null;
              return (
                <details key={group.label} className="exec-nav-group" open>
                  <summary>{group.label}</summary>
                  <div className="exec-nav-list">
                    {items.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        className={`exec-nav-btn ${tab === item.key ? 'active' : ''}`}
                        aria-current={tab === item.key ? 'page' : undefined}
                        onClick={() => setTab(item.key)}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </details>
              );
            })}
          </nav>

          <div className="exec-sidebar-footer">
            <Link href="/tg" className="exec-nav-btn">
              <Send size={16} />
              <span>{t.nav.tgMiniApp}</span>
            </Link>
            {isLive ? (
              <button type="button" className="exec-nav-btn" onClick={handleSignOut}>
                <LogOut size={16} />
                <span>{t.auth.signOut}</span>
              </button>
            ) : (
              <Link href="/login" className="exec-nav-btn">
                <LogIn size={16} />
                <span>{t.auth.signIn}</span>
              </Link>
            )}
            <div className="exec-user-row">
              <span className="exec-avatar">{initials}</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {userDisplayName}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--exec-muted)' }}>
                  {t.roleNames.super_admin}
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Column */}
        <div className="exec-body">
          <header className="exec-topbar">
            <div className="exec-topbar-left">
              <div className="exec-breadcrumb">
                <span className="exec-breadcrumb-role">{t.roleNames.super_admin}</span>
                <span className="exec-breadcrumb-sep">/</span>
                <span className="exec-breadcrumb-page">{activeNavItem?.label || t.nav.dashboard}</span>
              </div>
              {bellLabel && (
                <span className="exec-bell-pill num">
                  <Clock size={12} />
                  <span>{bellLabel}</span>
                </span>
              )}
            </div>

            <div className="exec-topbar-right">
              <button
                type="button"
                className="exec-cmd-trigger"
                onClick={openCmdPalette}
                aria-label="Tezkor qidiruv"
              >
                <Search size={13} />
                <span className="exec-cmd-label">Tezkor o&apos;tish</span>
                <kbd className="exec-kbd">Ctrl+K</kbd>
              </button>

              <span className="exec-status-badge">
                <span className={`status-dot ${isLive ? '' : 'offline'}`} />
                {isLive ? t.auth.liveApi : t.auth.offlineDemo}
              </span>

              {!isLive && (
                <select
                  aria-label="Rolni tanlash"
                  className="exec-ctrl-select"
                  value={role}
                  onChange={(e) => {
                    const nextRole = e.target.value as RoleKey;
                    setRole(nextRole);
                    setTab('dashboard');
                  }}
                >
                  <option value="super_admin">{t.roleNames.super_admin}</option>
                  <option value="teacher">{t.roleNames.teacher}</option>
                  <option value="parent">{t.roleNames.parent}</option>
                  <option value="student">{t.roleNames.student}</option>
                </select>
              )}

              <select
                aria-label="Tilni tanlash"
                className="exec-ctrl-select"
                value={locale}
                onChange={(e) => applyLocale(e.target.value as Locale)}
              >
                <option value="uz-Latn">O&apos;z</option>
                <option value="uz-Cyrl">Ўз</option>
                <option value="ru">RU</option>
                <option value="en">EN</option>
              </select>

              <button
                type="button"
                className="exec-ctrl-btn"
                aria-label="Mavzuni almashtirish"
                onClick={() => applyTheme(theme === 'dark' ? 'light' : 'dark')}
              >
                {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              </button>

              {!isLive && (
                <Link href="/login" className="exec-ctrl-btn exec-ctrl-btn-primary">
                  <LogIn size={13} />
                  <span>{t.auth.signIn}</span>
                </Link>
              )}
            </div>
          </header>

          <main className="exec-main">
            {tab === 'dashboard' ? (
              <DirectorDashboard
                isLive={isLive}
                dashStats={dashStats}
                schoolName={schoolDisplayName}
                onNavigate={(target) => setTab(target)}
              />
            ) : (
              tabPanels
            )}
          </main>
        </div>

        {/* Native Command Palette Dialog (Ctrl+K) — Modern Web Guidance */}
        <dialog
          ref={cmdDialogRef}
          className="maktab-dialog"
          aria-labelledby="cmd-palette-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCmdPalette();
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <h2 id="cmd-palette-title" style={{ fontSize: '1rem', fontWeight: 700 }}>
              Tezkor bo&apos;limga o&apos;tish
            </h2>
            <button
              type="button"
              className="exec-ctrl-btn"
              aria-label="Yopish"
              onClick={closeCmdPalette}
            >
              <X size={14} />
            </button>
          </div>
          <input
            type="search"
            className="text-input"
            placeholder="Bo'lim nomini yozing (masalan: Moliya, Jurnal, Turniket)..."
            value={cmdQuery}
            onChange={(e) => setCmdQuery(e.target.value)}
            autoFocus
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 300, overflowY: 'auto' }}>
            {filteredCmdItems.length === 0 ? (
              <div className="field-hint" style={{ padding: '10px 4px' }}>
                Mos bo&apos;lim topilmadi.
              </div>
            ) : (
              filteredCmdItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className="exec-cmd-item"
                  onClick={() => {
                    setTab(item.key);
                    closeCmdPalette();
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {tab === item.key && <span className="badge badge-blue">Joriy</span>}
                </button>
              ))
            )}
          </div>
        </dialog>
      </div>
    );
  }

  return (
    <div className="app-shell" data-role={role}>
      {legacySidebar}
      <main className="main-area">
        {legacyHeader}
        {tab === 'dashboard' && legacyDashboard}
        {tabPanels}
      </main>
    </div>
  );
}
