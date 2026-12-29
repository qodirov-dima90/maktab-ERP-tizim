'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  ClipboardList,
  Database,
  Home,
  Lock,
  Send,
  Settings,
  Shield,
  Sparkles,
  Star,
  Award,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react';
import { calculateUzbekSchoolMetrics, type Locale, type ThemeMode } from '@maktab/shared';
import { DICTIONARIES } from '@/lib/i18n';

type RoleKey = 'super_admin' | 'teacher' | 'parent' | 'student';
type TabKey =
  | 'dashboard'
  | 'journal'
  | 'attendance'
  | 'homework'
  | 'timetable'
  | 'notes'
  | 'kidsMode'
  | 'dataEntry'
  | 'roles'
  | 'settings';

const INITIAL_STUDENTS = [
  { id: 's1', name: 'Abdullayev Sardor', cells: ['5', '4', '5', '5', ''] },
  { id: 's2', name: 'Ergasheva Madina', cells: ['5', '5', '4', '5', '5'] },
  { id: 's3', name: 'Hasanov Bobur', cells: ['3', '3', '4', '3', ''] },
  { id: 's4', name: 'Ismoilova Zarina', cells: ['5', '4', '5', '4', '5'] },
  { id: 's5', name: 'Karimova Sevara', cells: ['5', '5', '4', '5', '5'] },
  { id: 's6', name: 'Mirzayev Otabek', cells: ['4', '5', '5', '5', '4'] },
  { id: 's7', name: 'Nazarova Nilufar', cells: ['4', '4', 'K', '4', ''] },
  { id: 's8', name: 'Toshpo\'latov Jahongir', cells: ['4', 'N', '4', '4', ''] },
];

const JOURNAL_DATES = [
  { label: '16.12', time: '08:30', locked: true },
  { label: '18.12', time: '10:00', locked: true },
  { label: '21.12', time: '11:30', locked: true },
  { label: '24.12', time: '09:15', locked: true },
  { label: '29.12', time: '10:00', locked: false },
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

export function MaktabPortal() {
  const [role, setRole] = useState<RoleKey>('super_admin');
  const [locale, setLocale] = useState<Locale>('uz-Latn');
  const [theme, setTheme] = useState<ThemeMode>('system');
  const [tab, setTab] = useState<TabKey>('dashboard');

  // Interactive Gradebook state
  const [rows, setRows] = useState(INITIAL_STUDENTS);
  const [savedMsg, setSavedMsg] = useState(false);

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

  // Interactive Homework state
  const [homeworks, setHomeworks] = useState([
    { id: 'h1', title: "Kasrlarni qo'shish, 124–128-mashqlar", subject: 'Matematika', cls: '5-A', due: '30.12.2026', done: 11, total: 14, tier: 'Barcha' },
    { id: 'h2', title: '"Bahor" mavzusida insho', subject: 'Ona tili', cls: '5-A', due: '31.12.2026', done: 6, total: 14, tier: 'Barcha' },
    { id: 'h3', title: 'Chiziqli tenglamalar (Yuqori daraja)', subject: 'Matematika', cls: '5-A', due: '02.01.2027', done: 4, total: 6, tier: 'Yuqori (4.5+)' },
  ]);
  const [newHwTitle, setNewHwTitle] = useState('');
  const [newHwTier, setNewHwTier] = useState('Barcha');

  // Interactive RBAC matrix state
  const [rbacMatrix, setRbacMatrix] = useState<Record<string, [boolean, boolean, boolean, boolean]>>({
    'Sinf jurnali': [true, true, true, false],
    Davomat: [true, true, true, false],
    'Uyga vazifa': [true, true, true, true],
    'Izohlar va ball': [true, true, true, false],
    'Dars jadvali': [true, false, false, false],
    Moliya: [false, false, false, false],
    'Oshxona va Ombor': [false, false, false, false],
  });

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
  };

  const allNumericGrades = useMemo(() => {
    return rows.flatMap((r) =>
      r.cells.map((c) => Number(c)).filter((n) => !Number.isNaN(n) && n >= 2 && n <= 5),
    );
  }, [rows]);

  const metrics = useMemo(() => calculateUzbekSchoolMetrics(allNumericGrades), [allNumericGrades]);

  const updateCell = (rowIdx: number, colIdx: number, val: string) => {
    if (JOURNAL_DATES[colIdx].locked && role !== 'super_admin') return;
    setRows((prev) =>
      prev.map((r, ri) =>
        ri === rowIdx ? { ...r, cells: r.cells.map((c, ci) => (ci === colIdx ? val : c)) } : r,
      ),
    );
    setSavedMsg(true);
    setTimeout(() => setSavedMsg(false), 1400);
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    rowIdx: number,
    colIdx: number,
  ) => {
    const key = e.key.toUpperCase();
    if (['5', '4', '3', '2', 'N', 'S', 'K'].includes(key)) {
      e.preventDefault();
      updateCell(rowIdx, colIdx, key);
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      updateCell(rowIdx, colIdx, '');
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      const nextR =
        e.key === 'ArrowUp' ? Math.max(0, rowIdx - 1) : e.key === 'ArrowDown' ? Math.min(rows.length - 1, rowIdx + 1) : rowIdx;
      const nextC =
        e.key === 'ArrowLeft' ? Math.max(0, colIdx - 1) : e.key === 'ArrowRight' ? Math.min(JOURNAL_DATES.length - 1, colIdx + 1) : colIdx;
      const el = document.getElementById(`cell-${nextR}-${nextC}`);
      el?.focus();
    }
  };

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode; roles: RoleKey[] }> = [
    { key: 'dashboard', label: t.nav.dashboard, icon: <Home size={18} />, roles: ['super_admin', 'teacher', 'parent', 'student'] },
    { key: 'journal', label: t.nav.journal, icon: <BookOpen size={18} />, roles: ['super_admin', 'teacher'] },
    { key: 'attendance', label: t.nav.attendance, icon: <CheckSquare size={18} />, roles: ['super_admin', 'teacher'] },
    { key: 'homework', label: t.nav.homework, icon: <ClipboardList size={18} />, roles: ['super_admin', 'teacher', 'parent', 'student'] },
    { key: 'timetable', label: t.nav.timetable, icon: <Calendar size={18} />, roles: ['super_admin', 'teacher', 'parent', 'student'] },
    { key: 'notes', label: t.nav.notes, icon: <Sparkles size={18} />, roles: ['super_admin', 'teacher', 'parent', 'student'] },
    { key: 'kidsMode', label: t.nav.kidsMode, icon: <Star size={18} />, roles: ['parent', 'student'] },
    { key: 'dataEntry', label: t.nav.dataEntry, icon: <Database size={18} />, roles: ['super_admin'] },
    { key: 'roles', label: t.nav.roles, icon: <Shield size={18} />, roles: ['super_admin'] },
    { key: 'settings', label: t.nav.settings, icon: <Settings size={18} />, roles: ['super_admin', 'teacher', 'parent', 'student'] },
  ];

  const visibleNav = navItems.filter((item) => item.roles.includes(role));

  const userDisplayName: Record<RoleKey, string> = {
    super_admin: 'Anvar Karimov',
    teacher: 'Dilnoza Alieva',
    parent: 'Nodira Karimova',
    student: 'Sevara Karimova (5-A)',
  };

  return (
    <div className="app-shell" data-role={role}>
      {/* Sidebar */}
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

        <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--border)' }}>
          <Link href="/tg" className="nav-btn" style={{ textDecoration: 'none' }}>
            <Send size={18} />
            <span>{t.nav.tgMiniApp}</span>
          </Link>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="main-area">
        <header className="role-banner">
          <div>
            <div className="role-banner-sub">
              {t.roleNames[role]} · {t.common.demoBanner}
            </div>
            <h1>
              {t.greeting}, {userDisplayName[role]}
            </h1>
          </div>

          <div className="toolbar-controls">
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

            <select
              aria-label="Tilni tanlash"
              className="chip-select"
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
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
          </div>
        </header>

        {/* DASHBOARD TAB */}
        {tab === 'dashboard' && (
          <>
            <section className="kpi-grid">
              <div className="card">
                <div className="kpi-value">684</div>
                <div className="kpi-label">{t.kpi.students}</div>
              </div>
              <div className="card">
                <div className="kpi-value">29</div>
                <div className="kpi-label">{t.kpi.classes}</div>
              </div>
              <div className="card">
                <div className="kpi-value">96.6%</div>
                <div className="kpi-label">{t.kpi.attendance30}</div>
              </div>
              <div className="card">
                <div className="kpi-value">{metrics.average}</div>
                <div className="kpi-label">{t.kpi.avgGrade30}</div>
              </div>
              <div className="card">
                <div className="kpi-value">{metrics.qualityPercent}%</div>
                <div className="kpi-label">{t.kpi.quality}</div>
              </div>
              <div className="card">
                <div className="kpi-value">{metrics.otmPercent}%</div>
                <div className="kpi-label">{t.kpi.otm}</div>
              </div>
            </section>

            <section className="two-col">
              <div className="card">
                <h2 style={{ fontSize: '1.05rem', marginBottom: 12 }}>{t.common.todayLessons}</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {SAMPLE_TIMETABLE.slice(0, 5).map((item) => (
                    <div key={item.slot} className="lesson-pill">
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                        <span>{item.slot}. {item.subject}</span>
                        <span className="badge badge-blue">{item.time}</span>
                      </div>
                      <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {item.teacher} · {item.room}-xona
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card">
                <h2 style={{ fontSize: '1.05rem', marginBottom: 12 }}>
                  {role === 'parent' ? 'Farzandlar holati' : 'Sinflar kesimida o\'rtacha baho'}
                </h2>
                {role === 'parent' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div className="lesson-pill">
                      <div style={{ fontWeight: 700 }}>Karimova Sevara (5-A)</div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        O&apos;rtacha: 4.58 · Davomat: 94.4% · 24 {t.common.points}
                      </div>
                    </div>
                    <div className="lesson-pill">
                      <div style={{ fontWeight: 700 }}>Karimov Amir (1-A)</div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        O&apos;rtacha: 4.15 · Davomat: 97.6% · 13 {t.common.stars}
                      </div>
                    </div>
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
        )}

        {/* CLASS GRADEBOOK (JOURNAL) TAB */}
        {tab === 'journal' && (
          <section className="card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <div>
                <h2 style={{ fontSize: '1.15rem' }}>{t.journal.title} · 5-A · Matematika</h2>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 4 }}>{t.journal.hint}</p>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {savedMsg && <span className="badge badge-green">{t.journal.saved}</span>}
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
                                  updateCell(rIdx, cIdx, next);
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
            <h2 style={{ fontSize: '1.15rem', marginBottom: 14 }}>
              {t.nav.attendance} · 5-A · Matematika (10:00–10:40)
            </h2>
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
                    placeholder="Vazifa mavzusi..."
                    value={newHwTitle}
                    onChange={(e) => setNewHwTitle(e.target.value)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: '1px solid var(--border)',
                      background: 'var(--surface-muted)',
                      color: 'var(--text)',
                    }}
                  />
                  <select
                    value={newHwTier}
                    onChange={(e) => setNewHwTier(e.target.value)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: '1px solid var(--border)',
                      background: 'var(--surface-muted)',
                      color: 'var(--text)',
                    }}
                  >
                    <option value="Barcha">Butun sinf (5-A)</option>
                    <option value="Yuqori (4.5+)">O&apos;zlashtirish: Yuqori (4.5+)</option>
                    <option value="O'rta (3.5–4.4)">O&apos;zlashtirish: O&apos;rta (3.5–4.4)</option>
                    <option value="Yordam kerak (<3.5)">O&apos;zlashtirish: Yordam kerak (&lt;3.5)</option>
                  </select>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      if (!newHwTitle.trim()) return;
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
              {DAYS.map((day) => (
                <div key={day} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <h3 style={{ fontSize: '0.95rem', paddingBottom: 4, borderBottom: '1px solid var(--border)' }}>{day}</h3>
                  {SAMPLE_TIMETABLE.map((slot) => (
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
              ))}
            </div>
          </section>
        )}

        {/* BEHAVIOR NOTES & GAMIFICATION TAB */}
        {tab === 'notes' && (
          <section className="two-col">
            <div className="card">
              <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>{t.nav.notes}</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {[
                  { pts: '+5', text: 'Darsda faol qatnashdi', student: 'Karimova Sevara · 5-A', positive: true },
                  { pts: '+3', text: "Do'stiga yordam berdi", student: 'Karimova Sevara · 5-A', positive: true },
                  { pts: '+5', text: "Vazifani a'lo bajardi", student: 'Karimov Amir · 1-A', positive: true },
                  { pts: '-1', text: 'Darsda telefon ishlatdi', student: 'Hasanov Bobur · 5-A', positive: false },
                ].map((n, idx) => (
                  <div key={idx} className="lesson-pill" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {[
                  { name: 'Maktab ruchkasi', cost: 10, stock: 40 },
                  { name: 'Bloknot', cost: 15, stock: 25 },
                  { name: 'Kinoga chipta', cost: 40, stock: 8 },
                  { name: 'Bir kunlik sayohat', cost: 90, stock: 5 },
                ].map((g) => (
                  <div key={g.name} className="lesson-pill" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <strong>{g.name}</strong>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Qoldi: {g.stock}</div>
                    </div>
                    <span className="badge badge-orange">{g.cost} {t.common.points}</span>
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
                <div style={{ fontSize: '0.85rem', opacity: 0.9 }}>1-A · Faqat rag&apos;bat va yulduzlar</div>
                <h2 style={{ fontSize: '1.5rem' }}>Zo&apos;r, Karimov Amir!</h2>
                <p style={{ marginTop: 4 }}>5 ta yulduz = yangi nishon · Yana 2 ta yulduz qoldi</p>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <Star key={i} size={30} fill={i <= 3 ? '#ffffff' : 'transparent'} color="#ffffff" />
                ))}
              </div>
            </div>

            <div className="two-col">
              <div className="card">
                <h3 style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Award size={18} /> Sertifikatlarim
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="lesson-pill"><strong>Eng faol kitobxon</strong><span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Noyabr 2026 · PDF</span></div>
                  <div className="lesson-pill"><strong>Matematika bellashuvi (2-o&apos;rin)</strong><span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Oktabr 2026 · PDF</span></div>
                </div>
              </div>
              <div className="card">
                <h3 style={{ marginBottom: 10 }}>Yutuqlarim (Nishonlar)</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {['Kitobxon', "Yaxshi do'st", 'Rassom', '10 ta yulduz', 'Bir oy kechikmadi'].map((b) => (
                    <span key={b} className="badge badge-orange">{b}</span>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* MASTER DATA ENTRY TAB */}
        {tab === 'dataEntry' && (
          <section className="card">
            <h2 style={{ fontSize: '1.15rem', marginBottom: 6 }}>{t.nav.dataEntry}</h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: 14 }}>
              Yuqoridan pastga to&apos;ldiring (bittalab, jadvalda yoki Excel import orqali):
            </p>
            <div className="kpi-grid">
              {[
                { name: 'Filiallar', count: 2 },
                { name: 'Binolar', count: 2 },
                { name: 'Xonalar', count: 58 },
                { name: 'Fanlar', count: 18 },
                { name: "O'qituvchi va xodimlar", count: 64 },
                { name: 'Sinflar', count: 29 },
                { name: "O'quvchilar", count: 684 },
                { name: 'Ota-onalar', count: 1120 },
              ].map((item) => (
                <div key={item.name} className="lesson-pill">
                  <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{item.count}</div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>{item.name}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* RBAC ROLES & PERMISSIONS TAB */}
        {tab === 'roles' && (
          <section className="card">
            <h2 style={{ fontSize: '1.15rem', marginBottom: 12 }}>{t.nav.roles} (Ustoz roli namunasi)</h2>
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="RBAC matrix">
              <table className="grade-table">
                <thead>
                  <tr>
                    <th>Modul</th>
                    <th>Ko&apos;rish</th>
                    <th>Qo&apos;shish</th>
                    <th>Tahrirlash</th>
                    <th>O&apos;chirish</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(rbacMatrix).map(([mod, perms]) => (
                    <tr key={mod}>
                      <th>{mod}</th>
                      {perms.map((allowed, idx) => (
                        <td key={idx}>
                          <input
                            type="checkbox"
                            checked={allowed}
                            onChange={() =>
                              setRbacMatrix((prev) => ({
                                ...prev,
                                [mod]: prev[mod].map((v, i) => (i === idx ? !v : v)) as [boolean, boolean, boolean, boolean],
                              }))
                            }
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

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
                    onClick={() => setLocale(code)}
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
      </main>
    </div>
  );
}
