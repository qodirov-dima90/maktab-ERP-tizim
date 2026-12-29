'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Copy, ExternalLink, UserCheck } from 'lucide-react';
import { api } from '@/lib/api';

const STAGES = ['ALL', 'NEW', 'CONTACTED', 'INTERVIEW', 'ACCEPTED', 'WAITLIST', 'ENROLLED'];

export function AdmissionsTab({ isLive }: { isLive: boolean }) {
  const [stage, setStage] = useState('ALL');
  const [counts, setCounts] = useState<Record<string, number>>({ ALL: 3, NEW: 1, INTERVIEW: 1, ACCEPTED: 1, ENROLLED: 0 });
  const [apps, setApps] = useState([
    { id: 'a1', appNumber: 'APP-2026-001', childName: 'Salimov Bekzod', targetGrade: 5, parentName: 'Salimov Olim', parentPhone: '+998901230001', stage: 'NEW', notes: 'Saytdan kelgan ariza' },
    { id: 'a2', appNumber: 'APP-2026-002', childName: 'Tursunova Malika', targetGrade: 1, parentName: 'Tursunova Aziza', parentPhone: '+998901230002', stage: 'INTERVIEW', notes: 'Chorshanba 14:00 suhbat' },
    { id: 'a3', appNumber: 'APP-2026-003', childName: 'Qosimov Diyor', targetGrade: 5, parentName: 'Qosimov Rustam', parentPhone: '+998901230003', stage: 'ACCEPTED', notes: 'Shartnoma tayyor' },
  ]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);

  const load = async (s = stage) => {
    if (!isLive) return;
    try {
      const res = await api.admissions.list(s);
      setCounts(res.stageCounts);
      setApps(res.applications.map((a) => ({ ...a, notes: a.notes ?? '' })));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Yuklashda xato');
    }
  };

  useEffect(() => {
    void load(stage);
  }, [isLive, stage]);

  const publicUrl = typeof window !== 'undefined' ? `${window.location.origin}/apply/novator` : '/apply/novator';

  return (
    <section className="card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: '1.15rem' }}>Qabul CRM (Voronka)</h2>
          <p className="field-hint">Ochiq havolani sayt yoki Instagramga qo&apos;ying — arizalar avtomatik tushadi.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            onClick={() => {
              navigator.clipboard?.writeText(publicUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            <Copy size={14} /> {copied ? 'Nusxalandi!' : 'Havoladan nusxa'}
          </button>
          <Link href="/apply/novator" className="btn-primary" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ExternalLink size={14} /> Ochiq forma
          </Link>
        </div>
      </div>

      {msg && <div className="alert-box alert-success" style={{ marginBottom: 12 }}>{msg}</div>}
      {err && <div className="alert-box alert-error" style={{ marginBottom: 12 }}>{err}</div>}

      <div className="sub-tabs">
        {STAGES.map((s) => (
          <button key={s} type="button" className={`btn-secondary ${stage === s ? 'active' : ''}`} onClick={() => setStage(s)}>
            {s} ({counts[s] ?? 0})
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {apps
          .filter((a) => stage === 'ALL' || a.stage === stage)
          .map((a) => (
            <div key={a.id} className="lesson-pill" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <strong>{a.childName}</strong> <span className="badge badge-blue">{a.targetGrade}-sinf</span> <span className="badge badge-orange">{a.stage}</span>
                <div className="field-hint">{a.appNumber} · Ota-ona: {a.parentName} ({a.parentPhone}) {a.notes ? `· ${a.notes}` : ''}</div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {a.stage !== 'ENROLLED' && (
                  <>
                    <select
                      className="select-input"
                      style={{ width: 'auto', padding: '5px 8px', fontSize: '0.82rem' }}
                      value={a.stage}
                      onChange={async (e) => {
                        const next = e.target.value;
                        if (isLive) await api.admissions.updateStage(a.id, next);
                        setApps((prev) => prev.map((x) => (x.id === a.id ? { ...x, stage: next } : x)));
                      }}
                    >
                      {STAGES.filter((s) => s !== 'ALL' && s !== 'ENROLLED').map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: '6px 12px', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      onClick={async () => {
                        try {
                          if (isLive) {
                            const res = await api.admissions.enroll(a.id);
                            setMsg(`${a.childName} o'quvchi bo'ldi! Login: ${res.student.login}, Parol: ${res.student.tempPassword}`);
                            await load();
                          } else {
                            setApps((prev) => prev.map((x) => (x.id === a.id ? { ...x, stage: 'ENROLLED' } : x)));
                            setMsg(`Demo: ${a.childName} o'quvchi qilib qabul qilindi.`);
                          }
                        } catch (ex) {
                          setErr(ex instanceof Error ? ex.message : 'Xato');
                        }
                      }}
                    >
                      <UserCheck size={14} /> O&apos;quvchi qilish
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
      </div>
    </section>
  );
}
