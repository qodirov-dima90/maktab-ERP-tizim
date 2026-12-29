'use client';

import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { api, downloadCsvFile } from '@/lib/api';

interface ReportCardData {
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
  overall: { average: number; qualityPercent: number; otmPercent: number };
}

const OFFLINE_REPORT: ReportCardData = {
  subjects: [
    { id: 'math', nameUzLatn: 'Matematika' },
    { id: 'eng', nameUzLatn: 'Ingliz tili' },
    { id: 'ona', nameUzLatn: 'Ona tili' },
  ],
  rows: [
    { studentId: 's5', fullName: 'Karimova Sevara', className: '5-A', subjectAverages: { math: 5, eng: 4.5, ona: 5 }, average: 4.83, qualityPercent: 100, otmPercent: 88, attendancePercent: 95.6, missedCount: 2, rank: 1 },
    { studentId: 's2', fullName: 'Ergasheva Madina', className: '5-A', subjectAverages: { math: 5, eng: 5, ona: 4 }, average: 4.67, qualityPercent: 100, otmPercent: 88, attendancePercent: 96.1, missedCount: 1, rank: 2 },
    { studentId: 's1', fullName: 'Abdullayev Sardor', className: '5-A', subjectAverages: { math: 4.5, eng: 4, ona: 4 }, average: 4.17, qualityPercent: 100, otmPercent: 64, attendancePercent: 98.9, missedCount: 0, rank: 3 },
  ],
  overall: { average: 4.56, qualityPercent: 100, otmPercent: 80.0 },
};

export function ReportsTab({ isLive }: { isLive: boolean }) {
  const [data, setData] = useState<ReportCardData>(OFFLINE_REPORT);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!isLive) return;
    api.journal
      .reportCard()
      .then((res) => setData(res))
      .catch((e) => setErr(e instanceof Error ? e.message : 'Yuklashda xato'));
  }, [isLive]);

  const handleExport = () => {
    const headers = [
      'Reyting',
      "O'quvchi",
      'Sinf',
      ...data.subjects.map((s) => s.nameUzLatn),
      "O'rtacha ball",
      'Bilim sifati %',
      "O'TM %",
      'Davomat %',
    ];
    const rows = data.rows.map((r) => [
      r.rank,
      r.fullName,
      r.className,
      ...data.subjects.map((s) => r.subjectAverages[s.id] ?? '—'),
      r.average,
      r.qualityPercent,
      r.otmPercent,
      r.attendancePercent,
    ]);
    downloadCsvFile('maktabos-tabel-otm.csv', headers, rows);
  };

  return (
    <section className="card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: '1.15rem' }}>Tabel va Baholar Hisoboti (O&apos;TM)</h2>
          <p className="field-hint">
            O&apos;TM formulasi: 5 = 100%, 4 = 64%, 3 = 36%, 2 = 16%.
          </p>
        </div>
        <button type="button" className="btn-primary" onClick={handleExport} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Download size={15} /> Excel (CSV) yuklab olish
        </button>
      </div>

      {err && <div className="alert-box alert-error" style={{ marginBottom: 12 }}>{err}</div>}

      <div className="kpi-grid" style={{ marginBottom: 14 }}>
        <div className="lesson-pill"><div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{data.overall.average}</div><div className="kpi-label">O&apos;rtacha ball</div></div>
        <div className="lesson-pill"><div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{data.overall.qualityPercent}%</div><div className="kpi-label">Bilim sifati</div></div>
        <div className="lesson-pill"><div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{data.overall.otmPercent}%</div><div className="kpi-label">O&apos;zlashtirish (O&apos;TM)</div></div>
      </div>

      <div className="table-wrapper" tabIndex={0} role="region" aria-label="Tabel va hisobot">
        <table className="grade-table">
          <thead>
            <tr>
              <th>#</th>
              <th>O&apos;quvchi</th>
              <th>Sinf</th>
              {data.subjects.map((s) => <th key={s.id}>{s.nameUzLatn}</th>)}
              <th>O&apos;rt.</th>
              <th>Bilim sifati</th>
              <th>O&apos;TM</th>
              <th>Davomat</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.studentId}>
                <td>{r.rank}</td>
                <th>{r.fullName}</th>
                <td>{r.className}</td>
                {data.subjects.map((s) => (
                  <td key={s.id}>{r.subjectAverages[s.id] ?? '—'}</td>
                ))}
                <td><strong>{r.average}</strong></td>
                <td>{r.qualityPercent}%</td>
                <td>{r.otmPercent}%</td>
                <td>{r.attendancePercent}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function AuditLogTab({ isLive }: { isLive: boolean }) {
  const [logs, setLogs] = useState<
    Array<{
      id: string;
      action: string;
      entity: string | null;
      createdAt: string;
      newValue: unknown;
      user: { login: string; firstName: string; lastName: string } | null;
    }>
  >([
    { id: 'a1', action: 'SCHOOL_INITIALIZED', entity: 'School', createdAt: new Date().toISOString(), newValue: { name: 'MaktabOS Demo' }, user: { login: 'director', firstName: 'Anvar', lastName: 'Karimov' } },
    { id: 'a2', action: 'GRADE_CREATED', entity: 'Grade', createdAt: new Date().toISOString(), newValue: { value: 5 }, user: { login: 'ustoz', firstName: 'Dilnoza', lastName: 'Alieva' } },
  ]);

  useEffect(() => {
    if (!isLive) return;
    api.academic
      .auditLogs()
      .then((res) => setLogs(res))
      .catch(() => {
        // Keep demo view if lacking permission
      });
  }, [isLive]);

  return (
    <section className="card">
      <h2 style={{ fontSize: '1.15rem', marginBottom: 12 }}>Amallar tarixi (Audit jurnali)</h2>
      <div className="table-wrapper" tabIndex={0} role="region" aria-label="Audit jurnali">
        <table className="grade-table">
          <thead>
            <tr>
              <th>Amal</th>
              <th>Foydalanuvchi</th>
              <th>Obyekt</th>
              <th>Tafsilot</th>
              <th>Vaqt</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <th><span className="badge badge-blue">{l.action}</span></th>
                <td>{l.user ? `${l.user.lastName} ${l.user.firstName} (${l.user.login})` : 'Tizim'}</td>
                <td>{l.entity || '—'}</td>
                <td style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.78rem' }}>
                  {l.newValue ? JSON.stringify(l.newValue) : '—'}
                </td>
                <td style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                  {new Date(l.createdAt).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
