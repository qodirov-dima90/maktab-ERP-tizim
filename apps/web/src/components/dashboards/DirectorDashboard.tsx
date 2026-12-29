'use client';

import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { DashboardData } from '@/lib/api';

type ExecutiveNavTarget =
  | 'reports'
  | 'turnstile'
  | 'finance'
  | 'admissions'
  | 'kitchenWarehouse'
  | 'tasks'
  | 'timetable'
  | 'attendance';

interface DirectorDashboardProps {
  isLive: boolean;
  dashStats: DashboardData;
  schoolName: string;
  onNavigate: (target: ExecutiveNavTarget) => void;
}

const WEEKDAY_NAMES: Record<number, string> = {
  1: 'Dushanba',
  2: 'Seshanba',
  3: 'Chorshanba',
  4: 'Payshanba',
  5: 'Juma',
};

const GRADE_COLORS: Record<number, string> = {
  5: '#059669',
  4: '#0f4c81',
  3: '#d97706',
  2: '#dc2626',
};

function formatUzsCompact(amount: number): string {
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1).replace(/\.0$/, '')} mln so'm`;
  }
  return `${Math.round(amount).toLocaleString('uz-UZ')} so'm`;
}

export function DirectorDashboard({
  isLive,
  dashStats,
  schoolName,
  onNavigate,
}: DirectorDashboardProps) {
  const [rightPanel, setRightPanel] = useState<'actions' | 'lessons'>('actions');

  const { present, excused, late, absent } = dashStats.attendanceBreakdown;
  const totalAtt = Math.max(1, present + excused + late + absent);
  const donutSegments = [
    { key: 'present', label: 'Keldi', count: present, pct: Math.round((present / totalAtt) * 100), color: '#059669' },
    { key: 'excused', label: 'Sababli', count: excused, pct: Math.round((excused / totalAtt) * 100), color: '#0284c7' },
    { key: 'late', label: 'Kechikdi', count: late, pct: Math.round((late / totalAtt) * 100), color: '#d97706' },
    { key: 'absent', label: 'Kelmadi', count: absent, pct: Math.round((absent / totalAtt) * 100), color: '#dc2626' },
  ];

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  // Daily attendance SVG polyline math (guarded against 0 or 1 points)
  const series = dashStats.dailyAttendance;
  const svgW = 320;
  const svgH = 128;
  const padL = 34;
  const padR = 12;
  const padT = 12;
  const padB = 24;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const minVal = series.length > 0 ? Math.max(0, Math.min(70, Math.floor(Math.min(...series.map((d) => d.percent)) / 10) * 10)) : 70;
  const maxVal = 100;
  const span = Math.max(10, maxVal - minVal);

  const pts = series.map((d, idx) => {
    const x = series.length === 1 ? padL + plotW / 2 : padL + (idx / (series.length - 1)) * plotW;
    const y = padT + (1 - Math.max(0, Math.min(1, (d.percent - minVal) / span))) * plotH;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), ...d };
  });

  const polylineStr = pts.map((p) => `${p.x},${p.y}`).join(' ');
  const areaStr =
    pts.length >= 2
      ? `${pts[0].x},${padT + plotH} ${polylineStr} ${pts[pts.length - 1].x},${padT + plotH}`
      : '';

  const maxBucketCount = Math.max(1, ...dashStats.gradeDistribution.buckets.map((b) => b.count));

  const ac = dashStats.actionCenter;
  const actionRows: Array<{
    key: string;
    severity: 'high' | 'med' | 'low' | 'ok';
    title: string;
    detail: string;
    metric: string;
    target: ExecutiveNavTarget;
  }> = [
    {
      key: 'turnstile',
      severity: ac.turnstileNotInClassCount > 0 ? 'high' : 'ok',
      title: 'Turniket va dars nazorati',
      detail:
        ac.turnstileNotInClassCount > 0
          ? ac.turnstileAlerts.map((a) => `${a.fullName}${a.className ? ` (${a.className})` : ''}`).join(', ')
          : "Barcha maktabga kirgan o'quvchilar darsda",
      metric: ac.turnstileNotInClassCount > 0 ? `${ac.turnstileNotInClassCount} ta ogohlantirish` : 'Barqaror',
      target: 'turnstile',
    },
    {
      key: 'finance',
      severity: ac.debtorsCount > 0 ? 'med' : 'ok',
      title: 'Moliya qarzdorligi',
      detail: ac.debtorsCount > 0 ? `${ac.debtorsCount} ta to'lanmagan / qisman faktura` : "Qarzdorlik yo'q",
      metric: ac.totalDebtUzs > 0 ? formatUzsCompact(ac.totalDebtUzs) : "0 so'm",
      target: 'finance',
    },
    {
      key: 'kitchen',
      severity: ac.kitchenShortagesCount > 0 ? 'med' : 'ok',
      title: 'Oshxona va ombor zaxirasi',
      detail:
        ac.topKitchenShortage
          ? `${ac.topKitchenShortage.name}: ${ac.topKitchenShortage.diff} ${ac.topKitchenShortage.unit} yetishmaydi`
          : '1 kunlik menyu uchun zaxira yetarli',
      metric: ac.kitchenShortagesCount > 0 ? `${ac.kitchenShortagesCount} ta mahsulot` : 'Yetarli',
      target: 'kitchenWarehouse',
    },
    {
      key: 'admissions',
      severity: ac.pendingAdmissionsCount > 0 ? 'low' : 'ok',
      title: 'Qabul CRM voronkasi',
      detail: ac.pendingAdmissionsCount > 0 ? "Yangi, bog'laniladigan va suhbatdagi arizalar" : "Faol ariza yo'q",
      metric: `${ac.pendingAdmissionsCount} ta ariza`,
      target: 'admissions',
    },
    {
      key: 'tasks',
      severity: ac.openTasksCount > 0 ? 'low' : 'ok',
      title: 'Xodimlar topshiriqlari',
      detail: ac.openTasksCount > 0 ? 'Jarayondagi yoki muddati o’tgan vazifalar' : 'Barchasi bajarilgan',
      metric: `${ac.openTasksCount} ta ochiq`,
      target: 'tasks',
    },
  ];

  const todayName = WEEKDAY_NAMES[dashStats.todayDayOfWeek] || 'Dushanba';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Page Title */}
      <div className="exec-page-head">
        <div>
          <h1>Boshqaruv paneli</h1>
          <p className="exec-page-sub">
            {schoolName} · {isLive ? "So'nggi 30 kunlik real ma'lumotlar" : 'Demo ma’lumotlar ko‘rinishi'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="exec-ctrl-btn" onClick={() => onNavigate('attendance')}>
            Davomat
          </button>
          <button type="button" className="exec-ctrl-btn exec-ctrl-btn-primary" onClick={() => onNavigate('reports')}>
            Hisobotlar
          </button>
        </div>
      </div>

      {/* Row 1: 5 Executive KPI Cards */}
      <section className="exec-kpi-grid" aria-label="Asosiy ko'rsatkichlar">
        <article className="exec-kpi-card">
          <div className="exec-kpi-label">O&apos;quvchilar</div>
          <div className="exec-kpi-value num">{dashStats.studentCount}</div>
          <div className="exec-kpi-meta">{dashStats.classCount} ta faol sinf</div>
        </article>
        <article className="exec-kpi-card">
          <div className="exec-kpi-label">O&apos;qituvchilar</div>
          <div className="exec-kpi-value num">{dashStats.teacherCount}</div>
          <div className="exec-kpi-meta">Shtatdagi pedagoglar</div>
        </article>
        <article className="exec-kpi-card">
          <div className="exec-kpi-label">Davomat (30 kun)</div>
          <div className="exec-kpi-value num">{dashStats.attendancePercent}%</div>
          <div className="exec-kpi-meta num">{present + excused + late + absent} ta belgi</div>
        </article>
        <article className="exec-kpi-card">
          <div className="exec-kpi-label">O&apos;rtacha baho</div>
          <div className="exec-kpi-value num">{dashStats.averageGrade}</div>
          <div className="exec-kpi-meta num">{dashStats.gradeDistribution.total} ta baho</div>
        </article>
        <article className="exec-kpi-card">
          <div className="exec-kpi-label">Bilim sifati · O&apos;TM</div>
          <div className="exec-kpi-value num">{dashStats.qualityPercent}%</div>
          <div className="exec-kpi-meta num">O&apos;TM: {dashStats.otmPercent}%</div>
        </article>
      </section>

      {/* Row 2: 3 Analytics Charts */}
      <section className="exec-charts-grid" aria-label="Akademik tahlillar">
        {/* Attendance Donut */}
        <article className="exec-card">
          <div className="exec-card-header">
            <h2 className="exec-card-title">Davomat tarkibi</h2>
            <span className="exec-card-meta">30 kun</span>
          </div>
          <div className="exec-donut-wrap">
            <svg
              width="112"
              height="112"
              viewBox="0 0 120 120"
              role="img"
              aria-label={`Davomat ${dashStats.attendancePercent} foiz`}
              style={{ flexShrink: 0 }}
            >
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="var(--exec-subtle)"
                strokeWidth="12"
              />
              {donutSegments.map((seg) => {
                if (seg.count <= 0) return null;
                const segLen = (seg.count / totalAtt) * circumference;
                const dashOffset = -cumulativeOffset;
                cumulativeOffset += segLen;
                return (
                  <circle
                    key={seg.key}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="12"
                    strokeDasharray={`${segLen} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    transform="rotate(-90 60 60)"
                  />
                );
              })}
              <text
                x="60"
                y="57"
                textAnchor="middle"
                fill="var(--exec-text)"
                fontSize="18"
                fontWeight="700"
                style={{ fontFamily: 'var(--font-mono), monospace' }}
              >
                {dashStats.attendancePercent}%
              </text>
              <text
                x="60"
                y="73"
                textAnchor="middle"
                fill="var(--exec-muted)"
                fontSize="10"
              >
                kelgan
              </text>
            </svg>

            <div className="exec-legend">
              {donutSegments.map((seg) => (
                <div key={seg.key} className="exec-legend-row">
                  <span className="exec-legend-label">
                    <span className="exec-legend-swatch" style={{ background: seg.color }} />
                    {seg.label}
                  </span>
                  <span className="num" style={{ color: 'var(--exec-muted)', fontSize: '0.78rem' }}>
                    <strong style={{ color: 'var(--exec-text)' }}>{seg.count}</strong> · {seg.pct}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </article>

        {/* Daily Attendance Trend Line Chart */}
        <article className="exec-card">
          <div className="exec-card-header">
            <h2 className="exec-card-title">Davomat dinamikasi</h2>
            <span className="exec-card-meta">Kunlar bo&apos;yicha</span>
          </div>
          {pts.length === 0 ? (
            <div className="exec-card-meta" style={{ padding: '24px 0' }}>
              Davomat ma&apos;lumotlari hali kiritilmagan.
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              width="100%"
              height="136"
              role="img"
              aria-label="Kunlik davomat foizi grafigi"
              style={{ overflow: 'visible' }}
            >
              {[minVal, Math.round((minVal + maxVal) / 2), maxVal].map((val) => {
                const y = padT + (1 - (val - minVal) / span) * plotH;
                return (
                  <g key={val}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="var(--exec-border)"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padL - 6}
                      y={y + 3}
                      textAnchor="end"
                      fill="var(--exec-muted)"
                      fontSize="9.5"
                      style={{ fontFamily: 'var(--font-mono), monospace' }}
                    >
                      {val}%
                    </text>
                  </g>
                );
              })}

              {areaStr && (
                <polygon
                  points={areaStr}
                  fill="var(--exec-accent)"
                  opacity="0.1"
                />
              )}
              {pts.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="var(--exec-accent)"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={polylineStr}
                />
              )}
              {pts.map((p) => (
                <circle
                  key={p.date}
                  cx={p.x}
                  cy={p.y}
                  r="3.2"
                  fill="var(--exec-surface)"
                  stroke="var(--exec-accent)"
                  strokeWidth="2"
                >
                  <title>{`${p.label}: ${p.percent}% (${p.total} ta belgi)`}</title>
                </circle>
              ))}

              {/* X-axis labels */}
              <text x={pts[0].x} y={svgH - 4} textAnchor="start" fill="var(--exec-muted)" fontSize="9.5">
                {pts[0].label}
              </text>
              {pts.length >= 3 && (
                <text
                  x={pts[Math.floor(pts.length / 2)].x}
                  y={svgH - 4}
                  textAnchor="middle"
                  fill="var(--exec-muted)"
                  fontSize="9.5"
                >
                  {pts[Math.floor(pts.length / 2)].label}
                </text>
              )}
              {pts.length >= 2 && (
                <text
                  x={pts[pts.length - 1].x}
                  y={svgH - 4}
                  textAnchor="end"
                  fill="var(--exec-muted)"
                  fontSize="9.5"
                >
                  {pts[pts.length - 1].label}
                </text>
              )}
            </svg>
          )}
        </article>

        {/* Grade Distribution Bar Chart */}
        <article className="exec-card">
          <div className="exec-card-header">
            <h2 className="exec-card-title">Baholar taqsimoti</h2>
            <span className="exec-card-meta num">{dashStats.gradeDistribution.total} ta</span>
          </div>
          <div className="exec-bar-cols">
            {dashStats.gradeDistribution.buckets.map((b) => {
              const heightPct = b.count > 0 ? Math.max(8, Math.round((b.count / maxBucketCount) * 100)) : 2;
              return (
                <div key={b.grade} className="exec-bar-col">
                  <div style={{ textAlign: 'center', lineHeight: 1.2 }}>
                    <div className="num" style={{ fontSize: '0.8rem', fontWeight: 700 }}>{b.count}</div>
                    <div className="num" style={{ fontSize: '0.68rem', color: 'var(--exec-muted)' }}>{b.percent}%</div>
                  </div>
                  <div className="exec-bar-track">
                    <div
                      className="exec-bar-fill"
                      style={{
                        height: `${heightPct}%`,
                        background: GRADE_COLORS[b.grade] || 'var(--exec-accent)',
                        opacity: b.count > 0 ? 1 : 0.3,
                      }}
                    />
                  </div>
                  <span className="num" style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--exec-muted)' }}>
                    {b.grade}
                  </span>
                </div>
              );
            })}
          </div>
        </article>
      </section>

      {/* Row 3: 2-Column Operational Split */}
      <section className="exec-split-grid">
        {/* Left: Real Per-Class Performance */}
        <article className="exec-card">
          <div className="exec-card-header">
            <div>
              <h2 className="exec-card-title">Sinflar kesimida o&apos;zlashtirish</h2>
              <span className="exec-card-meta">Real jurnal baholari asosida</span>
            </div>
            <button type="button" className="exec-link-btn" onClick={() => onNavigate('reports')}>
              Batafsil hisobot →
            </button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="exec-class-table">
              <thead>
                <tr>
                  <th>Sinf</th>
                  <th>O&apos;quvchi</th>
                  <th>Dinamika</th>
                  <th style={{ textAlign: 'right' }}>O&apos;rt.</th>
                  <th style={{ textAlign: 'right' }}>Sifat</th>
                  <th style={{ textAlign: 'right' }}>O&apos;TM</th>
                </tr>
              </thead>
              <tbody>
                {dashStats.classAverages.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ color: 'var(--exec-muted)', padding: '14px 6px' }}>
                      Hozircha sinflar bo&apos;yicha baholar mavjud emas.
                    </td>
                  </tr>
                ) : (
                  dashStats.classAverages.map((cls) => {
                    const hasGrades = cls.gradeCount > 0;
                    return (
                      <tr key={cls.classId}>
                        <td><strong>{cls.className}</strong></td>
                        <td className="num" style={{ color: 'var(--exec-muted)' }}>{cls.studentCount}</td>
                        <td>
                          <div className="exec-mini-progress" title={hasGrades ? `O'rtacha: ${cls.averageGrade}/5` : 'Baho kiritilmagan'}>
                            <span style={{ width: `${hasGrades ? Math.min(100, Math.round((cls.averageGrade / 5) * 100)) : 0}%` }} />
                          </div>
                        </td>
                        <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>
                          {hasGrades ? cls.averageGrade : '—'}
                        </td>
                        <td className="num" style={{ textAlign: 'right' }}>
                          {hasGrades ? `${cls.qualityPercent}%` : '—'}
                        </td>
                        <td className="num" style={{ textAlign: 'right', color: 'var(--exec-muted)' }}>
                          {hasGrades ? `${cls.otmPercent}%` : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </article>

        {/* Right: Action Center | Today's Lessons */}
        <article className="exec-card">
          <div className="exec-card-header" style={{ flexWrap: 'wrap' }}>
            <h2 className="exec-card-title">
              {rightPanel === 'actions' ? 'Diqqat markazi' : `Bugungi darslar · ${todayName}`}
            </h2>
            <div className="exec-seg" role="tablist" aria-label="Boshqaruv paneli">
              <button
                type="button"
                role="tab"
                aria-selected={rightPanel === 'actions'}
                className={rightPanel === 'actions' ? 'active' : ''}
                onClick={() => setRightPanel('actions')}
              >
                Diqqat markazi
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightPanel === 'lessons'}
                className={rightPanel === 'lessons' ? 'active' : ''}
                onClick={() => setRightPanel('lessons')}
              >
                Bugungi darslar
              </button>
            </div>
          </div>

          {rightPanel === 'actions' ? (
            <div className="exec-action-list">
              {actionRows.map((row) => (
                <button
                  key={row.key}
                  type="button"
                  className="exec-action-row"
                  onClick={() => onNavigate(row.target)}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
                    <span className={`exec-severity-dot ${row.severity}`} style={{ marginTop: 6 }} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.855rem', fontWeight: 600 }}>{row.title}</div>
                      <div
                        style={{
                          fontSize: '0.75rem',
                          color: 'var(--exec-muted)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {row.detail}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <span className="num" style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--exec-text)' }}>
                      {row.metric}
                    </span>
                    <ChevronRight size={14} style={{ color: 'var(--exec-muted)' }} />
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="exec-action-list">
              {dashStats.todayLessons.length === 0 ? (
                <div className="exec-card-meta" style={{ padding: '18px 0' }}>
                  {todayName} uchun faol dars jadvali topilmadi.
                </div>
              ) : (
                dashStats.todayLessons.slice(0, 6).map((l) => (
                  <div key={l.id} className="exec-lesson-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span className="exec-lesson-slot num">{l.slotNumber}</span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                          {l.className} · {l.subject}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--exec-muted)' }}>
                          {l.teacher}
                          {l.room ? ` · ${l.room}-xona` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="num" style={{ fontSize: '0.74rem', color: 'var(--exec-muted)', flexShrink: 0 }}>
                      {l.startTime}–{l.endTime}
                    </span>
                  </div>
                ))
              )}
              <button
                type="button"
                className="exec-link-btn"
                style={{ alignSelf: 'flex-end', marginTop: 2 }}
                onClick={() => onNavigate('timetable')}
              >
                To&apos;liq dars jadvali →
              </button>
            </div>
          )}
        </article>
      </section>
    </div>
  );
}
