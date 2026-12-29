'use client';

import React, { useEffect, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { api, downloadCsvFile } from '@/lib/api';

interface ParsedImportRow {
  firstName: string;
  lastName: string;
  middleName?: string;
  className: string;
  parentName?: string;
  parentPhone?: string;
}

const SAMPLE_CSV = `Familiya,Ism,Sinf,Ota-ona ismi,Telefon
Alimov,Jasur,5-A,Alimov Rustam,+998901234567
Karimova,Zilola,1-A,Karimova Nodira,+998901110001
Testov,Bekzod,9-Z,Testov Olim,123`;

function parseCsvText(text: string): ParsedImportRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const startIdx = /familiya|lastname/i.test(lines[0]) ? 1 : 0;
  return lines.slice(startIdx).map((line) => {
    const parts = line.split(/[;,]/).map((p) => p.trim().replace(/^"|"$/g, ''));
    return {
      lastName: parts[0] || '',
      firstName: parts[1] || '',
      className: parts[2] || '',
      parentName: parts[3] || '',
      parentPhone: parts[4] || '',
    };
  });
}

export function DataEntryTab({ isLive }: { isLive: boolean }) {
  const [mode, setMode] = useState<'overview' | 'create' | 'csv'>('overview');
  const [counts, setCounts] = useState({
    branches: 1,
    buildings: 1,
    rooms: 2,
    subjects: 5,
    classes: 2,
    students: 12,
    parents: 1,
    teachers: 2,
  });
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([]);
  const [buildings, setBuildings] = useState<Array<{ id: string; name: string }>>([]);
  const [academicYears, setAcademicYears] = useState<Array<{ id: string; name: string }>>([]);
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>([]);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Quick Create states
  const [branchName, setBranchName] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [className, setClassName] = useState('');
  const [gradeLevel, setGradeLevel] = useState(5);
  const [studentFirst, setStudentFirst] = useState('');
  const [studentLast, setStudentLast] = useState('');
  const [studentClassId, setStudentClassId] = useState('');

  // CSV Import state
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [dryRunResult, setDryRunResult] = useState<{
    validCount: number;
    errorCount: number;
    errors: Array<{ row: number; message: string }>;
    preview: Array<{ row: number; firstName: string; lastName: string; className: string; parentPhone?: string }>;
  } | null>(null);
  const [importBusy, setImportBusy] = useState(false);

  const loadStructure = async () => {
    if (!isLive) return;
    try {
      const s = await api.academic.structure();
      setCounts(s.counts);
      setBranches(s.branches);
      setBuildings(s.buildings);
      setAcademicYears(s.academicYears);
      setClasses(s.classes);
      if (s.classes[0] && !studentClassId) setStudentClassId(s.classes[0].id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Yuklashda xato');
    }
  };

  useEffect(() => {
    void loadStructure();
  }, [isLive]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setDryRunResult(null);
  };

  const handleDryRun = async () => {
    setErr('');
    setMsg('');
    const rows = parseCsvText(csvText);
    if (rows.length === 0) {
      setErr('CSV qatorlari topilmadi');
      return;
    }
    setImportBusy(true);
    try {
      if (isLive) {
        const res = await api.academic.importStudentsCsv({ dryRun: true, rows });
        setDryRunResult({
          validCount: res.validCount ?? 0,
          errorCount: res.errorCount,
          errors: res.errors,
          preview: res.preview ?? [],
        });
      } else {
        const errors: Array<{ row: number; message: string }> = [];
        const preview: Array<{ row: number; firstName: string; lastName: string; className: string; parentPhone?: string }> = [];
        rows.forEach((r, i) => {
          if (!r.firstName || !r.lastName) errors.push({ row: i + 1, message: 'Ism va familiya majburiy' });
          else if (!['5-A', '1-A'].includes(r.className)) errors.push({ row: i + 1, message: `Sinf topilmadi: "${r.className}"` });
          else if (r.parentPhone && r.parentPhone.replace(/\D/g, '').length < 9) errors.push({ row: i + 1, message: `Telefon raqami to'liq emas: "${r.parentPhone}"` });
          else preview.push({ row: i + 1, firstName: r.firstName, lastName: r.lastName, className: r.className, parentPhone: r.parentPhone });
        });
        setDryRunResult({ validCount: preview.length, errorCount: errors.length, errors, preview });
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Tekshiruv xatosi');
    } finally {
      setImportBusy(false);
    }
  };

  const handleCommitImport = async () => {
    const rows = parseCsvText(csvText);
    setImportBusy(true);
    setErr('');
    setMsg('');
    try {
      if (isLive) {
        const res = await api.academic.importStudentsCsv({ dryRun: false, rows });
        setMsg(`${res.createdCount ?? 0} ta o'quvchi qo'shildi va login/parol yaratildi!`);
        if (res.credentials?.length) {
          downloadCsvFile(
            'yangi-oquvchilar-parollar.csv',
            ['F.I.Sh.', 'Sinf', 'Rol', 'Login', 'Vaqtinchalik parol'],
            res.credentials.map((c) => [c.fullName, c.className, c.role, c.login, c.tempPassword]),
          );
        }
        await loadStructure();
      } else {
        setMsg(`Demo: ${dryRunResult?.validCount ?? 0} ta qator qo'shildi.`);
      }
      setDryRunResult(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Import xatosi');
    } finally {
      setImportBusy(false);
    }
  };

  return (
    <section className="card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: '1.15rem' }}>Ma&apos;lumot kiritish</h2>
          <p className="field-hint">Yuqoridan pastga to&apos;ldiring: bittalab yoki Excel/CSV import orqali.</p>
        </div>
        <div className="sub-tabs" style={{ marginBottom: 0 }}>
          <button type="button" className={`btn-secondary ${mode === 'overview' ? 'active' : ''}`} onClick={() => setMode('overview')}>Umumiy</button>
          <button type="button" className={`btn-secondary ${mode === 'create' ? 'active' : ''}`} onClick={() => setMode('create')}>Bittalab qo&apos;shish</button>
          <button type="button" className={`btn-secondary ${mode === 'csv' ? 'active' : ''}`} onClick={() => setMode('csv')}>Excel / CSV import</button>
        </div>
      </div>

      {msg && <div className="alert-box alert-success" style={{ marginBottom: 12 }}>{msg}</div>}
      {err && <div className="alert-box alert-error" style={{ marginBottom: 12 }}>{err}</div>}

      {mode === 'overview' && (
        <div className="kpi-grid">
          {[
            { name: 'Filiallar', count: counts.branches },
            { name: 'Binolar', count: counts.buildings },
            { name: 'Xonalar', count: counts.rooms },
            { name: 'Fanlar', count: counts.subjects },
            { name: "O'qituvchilar", count: counts.teachers },
            { name: 'Sinflar', count: counts.classes },
            { name: "O'quvchilar", count: counts.students },
            { name: 'Ota-onalar', count: counts.parents },
          ].map((item) => (
            <div key={item.name} className="lesson-pill">
              <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{item.count}</div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{item.name}</div>
            </div>
          ))}
        </div>
      )}

      {mode === 'create' && (
        <div className="two-col">
          <form
            className="lesson-pill"
            style={{ gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!isLive || !branchName.trim()) return;
              try {
                await api.academic.createBranch({ name: branchName.trim() });
                setBranchName('');
                setMsg('Filial yaratildi!');
                await loadStructure();
              } catch (ex) {
                setErr(ex instanceof Error ? ex.message : 'Xato');
              }
            }}
          >
            <strong>Yangi filial</strong>
            <input className="text-input" placeholder="Filial nomi..." value={branchName} onChange={(e) => setBranchName(e.target.value)} required />
            <button type="submit" className="btn-primary">Saqlash</button>
          </form>

          <form
            className="lesson-pill"
            style={{ gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!isLive || !subjectName.trim()) return;
              try {
                await api.academic.createSubject({ nameUzLatn: subjectName.trim() });
                setSubjectName('');
                setMsg('Fan yaratildi!');
                await loadStructure();
              } catch (ex) {
                setErr(ex instanceof Error ? ex.message : 'Xato');
              }
            }}
          >
            <strong>Yangi fan</strong>
            <input className="text-input" placeholder="Masalan: Fizika" value={subjectName} onChange={(e) => setSubjectName(e.target.value)} required />
            <button type="submit" className="btn-primary">Saqlash</button>
          </form>

          <form
            className="lesson-pill"
            style={{ gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!isLive || !branches[0] || !academicYears[0]) {
                setErr('Avval Live API ga kiring');
                return;
              }
              try {
                await api.academic.createClass({
                  branchId: branches[0].id,
                  academicYearId: academicYears[0].id,
                  name: className.trim(),
                  gradeLevel,
                });
                setClassName('');
                setMsg('Sinf yaratildi!');
                await loadStructure();
              } catch (ex) {
                setErr(ex instanceof Error ? ex.message : 'Xato');
              }
            }}
          >
            <strong>Yangi sinf</strong>
            <div className="form-grid">
              <input className="text-input" placeholder="Masalan: 6-A" value={className} onChange={(e) => setClassName(e.target.value)} required />
              <input className="text-input" type="number" min={0} max={11} value={gradeLevel} onChange={(e) => setGradeLevel(Number(e.target.value))} required />
            </div>
            <button type="submit" className="btn-primary">Saqlash</button>
          </form>

          <form
            className="lesson-pill"
            style={{ gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!isLive) {
                setErr('Avval Live API ga kiring');
                return;
              }
              try {
                const res = await api.users.create({
                  firstName: studentFirst.trim(),
                  lastName: studentLast.trim(),
                  roleSlugs: ['student'],
                  classId: studentClassId || undefined,
                });
                setStudentFirst('');
                setStudentLast('');
                setMsg(`O'quvchi yaratildi! Login: ${res.user.login}, Vaqtinchalik parol: ${res.tempPassword}`);
                await loadStructure();
              } catch (ex) {
                setErr(ex instanceof Error ? ex.message : 'Xato');
              }
            }}
          >
            <strong>Yangi o&apos;quvchi (Login bilan)</strong>
            <div className="form-grid">
              <input className="text-input" placeholder="Familiya" value={studentLast} onChange={(e) => setStudentLast(e.target.value)} required />
              <input className="text-input" placeholder="Ism" value={studentFirst} onChange={(e) => setStudentFirst(e.target.value)} required />
            </div>
            <select className="select-input" value={studentClassId} onChange={(e) => setStudentClassId(e.target.value)}>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <button type="submit" className="btn-primary">O&apos;quvchini qo&apos;shish</button>
          </form>
        </div>
      )}

      {mode === 'csv' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="btn-secondary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={() =>
                downloadCsvFile(
                  'oquvchilar-shablon.csv',
                  ['Familiya', 'Ism', 'Sinf', 'Ota-ona ismi', 'Telefon'],
                  [['Alimov', 'Jasur', '5-A', 'Alimov Rustam', '+998901234567']],
                )
              }
            >
              <Download size={15} /> Shablon yuklab olish (.csv)
            </button>

            <label className="btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Upload size={15} /> Fayl tanlash (.csv)
              <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} hidden />
            </label>
          </div>

          <div className="field-group">
            <label htmlFor="csv-paste" className="field-label">CSV ma&apos;lumotlari (Familiya, Ism, Sinf, Ota-ona ismi, Telefon)</label>
            <textarea
              id="csv-paste"
              className="textarea-input"
              rows={5}
              style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.84rem' }}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setDryRunResult(null);
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-secondary" disabled={importBusy} onClick={handleDryRun}>
              Tekshirish (Dry-Run)
            </button>
            {dryRunResult && dryRunResult.validCount > 0 && (
              <button type="button" className="btn-primary" disabled={importBusy} onClick={handleCommitImport}>
                {dryRunResult.validCount} ta qatorni qo&apos;shish
              </button>
            )}
          </div>

          {dryRunResult && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 10 }}>
                <span className="badge badge-green">Tayyor qator: {dryRunResult.validCount}</span>
                <span className="badge badge-red">Xato qator: {dryRunResult.errorCount}</span>
              </div>

              {dryRunResult.errors.length > 0 && (
                <div className="alert-box alert-error" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {dryRunResult.errors.map((e, i) => (
                    <div key={i}>
                      <strong>{e.row}-qator:</strong> {e.message}
                    </div>
                  ))}
                </div>
              )}

              {dryRunResult.preview.length > 0 && (
                <div className="table-wrapper" tabIndex={0} role="region" aria-label="Tayyor qatorlar">
                  <table className="grade-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Familiya</th>
                        <th>Ism</th>
                        <th>Sinf</th>
                        <th>Ota-ona telefoni</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dryRunResult.preview.map((r) => (
                        <tr key={r.row}>
                          <td>{r.row}</td>
                          <th>{r.lastName}</th>
                          <td>{r.firstName}</td>
                          <td>{r.className}</td>
                          <td>{r.parentPhone || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {buildings.length > 0 && (
            <div className="field-hint">Faol binolar: {buildings.map((b) => b.name).join(', ')}</div>
          )}
        </div>
      )}
    </section>
  );
}
