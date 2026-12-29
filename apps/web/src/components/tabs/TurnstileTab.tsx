'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';

export function TurnstileTab({ isLive }: { isLive: boolean }) {
  const [filter, setFilter] = useState<'ALL' | 'NOT_IN_CLASS' | 'IN_SCHOOL' | 'NOT_ENTERED' | 'EXITED'>('ALL');
  const [summary, setSummary] = useState({ all: 8, notInClass: 1, inSchool: 6, notEntered: 1, exited: 0 });
  const [students, setStudents] = useState([
    { studentId: 's8', fullName: "Toshpo'latov Jahongir", className: '5-A', status: 'NOT_IN_CLASS', arrivedAt: '2026-12-29T08:08:00Z' },
    { studentId: 's1', fullName: 'Abdullayev Sardor', className: '5-A', status: 'IN_SCHOOL', arrivedAt: '2026-12-29T08:05:00Z' },
    { studentId: 's5', fullName: 'Karimova Sevara', className: '5-A', status: 'IN_SCHOOL', arrivedAt: '2026-12-29T08:11:00Z' },
    { studentId: 's3', fullName: 'Hasanov Bobur', className: '5-A', status: 'NOT_ENTERED', arrivedAt: null as string | null },
  ]);
  const [cards, setCards] = useState<Array<{ cardUid: string; user: { firstName: string; lastName: string } }>>([]);
  const [msg, setMsg] = useState('');

  const load = async (st = filter) => {
    if (!isLive) return;
    try {
      const [today, c] = await Promise.all([api.turnstile.today(st), api.turnstile.cards()]);
      setSummary(today.summary);
      setStudents(today.students);
      setCards(c);
    } catch {
      // fallback
    }
  };

  useEffect(() => {
    void load(filter);
  }, [isLive, filter]);

  const statusBadge = (s: string) => {
    if (s === 'NOT_IN_CLASS') return <span className="badge badge-red"><AlertTriangle size={12} /> Darsda yo&apos;q!</span>;
    if (s === 'IN_SCHOOL') return <span className="badge badge-green">Maktabda</span>;
    if (s === 'EXITED') return <span className="badge badge-orange">Chiqib ketgan</span>;
    return <span className="badge badge-blue">Kirmagan</span>;
  };

  return (
    <section className="card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={18} /> Turniket — Kim maktabda, kim darsga kirmagan
          </h2>
          <p className="field-hint">Hikvision / ZKTeco RFID va FaceID jurnali hamda dars davomatining real-time solishtiruvi.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={async () => {
              if (isLive && cards[0]) {
                await api.turnstile.ingestTap(cards[0].cardUid, 'IN');
                setMsg(`Simulyatsiya: ${cards[0].user.lastName} ${cards[0].user.firstName} kirdi (${cards[0].cardUid})`);
                await load();
              } else {
                setMsg('Simulyatsiya: RFID-1001 maktabga kirdi!');
              }
            }}
          >
            Test Tap (Kirish)
          </button>
        </div>
      </div>

      {msg && <div className="alert-box alert-success" style={{ marginBottom: 12 }}>{msg}</div>}

      <div className="sub-tabs">
        {([
          ['ALL', `Hammasi (${summary.all})`],
          ['NOT_IN_CLASS', `Darsda yo'q (${summary.notInClass})`],
          ['IN_SCHOOL', `Maktabda (${summary.inSchool})`],
          ['NOT_ENTERED', `Kirmagan (${summary.notEntered})`],
          ['EXITED', `Chiqib ketgan (${summary.exited})`],
        ] as const).map(([key, label]) => (
          <button key={key} type="button" className={`btn-secondary ${filter === key ? 'active' : ''}`} onClick={() => setFilter(key)}>
            {label}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {students
          .filter((st) => filter === 'ALL' || st.status === filter)
          .map((st) => (
            <div
              key={st.studentId}
              className="lesson-pill"
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderColor: st.status === 'NOT_IN_CLASS' ? '#ef4444' : undefined,
              }}
            >
              <div>
                <strong>{st.fullName}</strong>
                <div className="field-hint">
                  {st.className} {st.arrivedAt ? `· Keldi: ${new Date(st.arrivedAt).toTimeString().slice(0, 5)}` : '· Turniketdan o\'tmagan'}
                </div>
              </div>
              {statusBadge(st.status)}
            </div>
          ))}
      </div>
    </section>
  );
}
