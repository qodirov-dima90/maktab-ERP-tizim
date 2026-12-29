'use client';

import React, { useState } from 'react';
import { Sparkles, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '@/lib/api';

interface Variant {
  variant_number: number;
  teacher_gaps: number;
  hard_subjects_late: number;
  unmet_preferences: number;
  slots: Array<{
    class_name: string;
    subject_name: string;
    teacher_name: string;
    room_name: string | null;
    day_of_week: number;
    slot_number: number;
  }>;
}

const DAY_NAMES = ['', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum'];

export function AutoTimetableTab({ isLive }: { isLive: boolean }) {
  const [minGaps, setMinGaps] = useState(true);
  const [hardMorning, setHardMorning] = useState(true);
  const [busy, setBusy] = useState(false);
  const [engine, setEngine] = useState('');
  const [variants, setVariants] = useState<Variant[]>([]);
  const [selectedVariant, setSelectedVariant] = useState(0);
  const [conflicts, setConflicts] = useState<Array<{ title: string; detail: string; suggestions: string[] }>>([]);
  const [msg, setMsg] = useState('');

  const handleGenerate = async () => {
    setBusy(true);
    setMsg('');
    setConflicts([]);
    try {
      if (isLive) {
        const res = await api.timetable.autoGenerate({
          days: 5,
          slotsPerDay: 7,
          lunchSlot: 6,
          minimizeTeacherGaps: minGaps,
          hardSubjectsMorning: hardMorning,
        });
        setEngine(res.engine);
        setVariants(res.variants);
        setConflicts(res.conflicts);
        setSelectedVariant(0);
      } else {
        setEngine('ortools-cp-sat (demo)');
        setVariants([
          {
            variant_number: 1,
            teacher_gaps: 0,
            hard_subjects_late: 0,
            unmet_preferences: 0,
            slots: [
              { class_name: '5-A', subject_name: 'Matematika', teacher_name: 'Alieva D.', room_name: '203', day_of_week: 1, slot_number: 1 },
              { class_name: '5-A', subject_name: 'Ingliz tili', teacher_name: 'Rahimov J.', room_name: '203', day_of_week: 1, slot_number: 2 },
              { class_name: '5-A', subject_name: 'Ona tili', teacher_name: 'Alieva D.', room_name: '203', day_of_week: 2, slot_number: 1 },
              { class_name: '5-A', subject_name: 'Informatika', teacher_name: 'Rahimov J.', room_name: '101', day_of_week: 3, slot_number: 2 },
            ],
          },
          { variant_number: 2, teacher_gaps: 1, hard_subjects_late: 0, unmet_preferences: 1, slots: [] },
          { variant_number: 3, teacher_gaps: 2, hard_subjects_late: 1, unmet_preferences: 2, slots: [] },
        ]);
      }
    } catch (e) {
      setConflicts([{ title: 'Xatolik', detail: e instanceof Error ? e.message : 'Solver xatosi', suggestions: [] }]);
    } finally {
      setBusy(false);
    }
  };

  const active = variants[selectedVariant];

  return (
    <section className="card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: '1.15rem' }}>Avtomatik dars jadvali (OR-Tools CP-SAT)</h2>
          <p className="field-hint">Ustozlar &ldquo;oyna&rdquo;sini kamaytirish va qiyin fanlarni ertalabga qo&apos;yish orqali 3 ta variant tuzadi.</p>
        </div>
        <button type="button" className="btn-primary" disabled={busy} onClick={handleGenerate} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Sparkles size={16} /> {busy ? 'Hisoblanmoqda...' : 'Jadvalni tuzish'}
        </button>
      </div>

      <div className="sub-tabs">
        <label className="lesson-pill" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={minGaps} onChange={(e) => setMinGaps(e.target.checked)} />
          Ustozda oyna kam bo&apos;lsin
        </label>
        <label className="lesson-pill" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={hardMorning} onChange={(e) => setHardMorning(e.target.checked)} />
          Qiyin fanlar ertalab (Matematika, Fizika, Informatika)
        </label>
        {engine && <span className="badge badge-blue">Dvigatel: {engine}</span>}
      </div>

      {msg && <div className="alert-box alert-success" style={{ marginBottom: 12 }}>{msg}</div>}

      {conflicts.length > 0 && (
        <div className="alert-box alert-error" style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
          {conflicts.map((c, idx) => (
            <div key={idx}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><AlertTriangle size={15} /> {c.title}</strong>
              <div style={{ fontSize: '0.84rem' }}>{c.detail}</div>
              {c.suggestions.length > 0 && (
                <ul style={{ marginLeft: 18, fontSize: '0.82rem' }}>
                  {c.suggestions.map((s) => <li key={s}>{s}</li>)}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {variants.length > 0 && (
        <>
          <div className="sub-tabs">
            {variants.map((v, i) => (
              <button key={v.variant_number} type="button" className={`btn-secondary ${i === selectedVariant ? 'active' : ''}`} onClick={() => setSelectedVariant(i)}>
                {v.variant_number}-variant (Oyna: {v.teacher_gaps})
              </button>
            ))}
          </div>

          {active && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="kpi-grid">
                <div className="lesson-pill"><div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{active.teacher_gaps}</div><div className="kpi-label">Ustozlar oynasi</div></div>
                <div className="lesson-pill"><div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{active.hard_subjects_late}</div><div className="kpi-label">Qiyin fan kun oxirida</div></div>
                <div className="lesson-pill"><div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{active.slots.length}</div><div className="kpi-label">Joylashtirilgan darslar</div></div>
              </div>

              {active.slots.length > 0 && (
                <div className="table-wrapper" tabIndex={0} role="region" aria-label="Jadval varianti">
                  <table className="grade-table">
                    <thead>
                      <tr><th>Kun</th><th>Soat</th><th>Sinf</th><th>Fan</th><th>Ustoz</th><th>Xona</th></tr>
                    </thead>
                    <tbody>
                      {active.slots.map((s, idx) => (
                        <tr key={idx}>
                          <td>{DAY_NAMES[s.day_of_week] || s.day_of_week}</td>
                          <td>{s.slot_number}-dars</td>
                          <th>{s.class_name}</th>
                          <td>{s.subject_name}</td>
                          <td>{s.teacher_name}</td>
                          <td>{s.room_name || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  onClick={async () => {
                    if (isLive && active.slots.length > 0) {
                      await api.timetable.publish(active.slots);
                      setMsg(`${active.variant_number}-variant e'lon qilindi!`);
                    } else {
                      setMsg(`Demo: ${active.variant_number}-variant e'lon qilindi.`);
                    }
                  }}
                >
                  <CheckCircle2 size={15} /> E&apos;lon qilish
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
