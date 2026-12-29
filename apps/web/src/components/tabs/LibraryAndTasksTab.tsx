'use client';

import React, { useEffect, useState } from 'react';
import { BookMarked, CheckSquare } from 'lucide-react';
import { api } from '@/lib/api';

export function LibraryTab({ isLive }: { isLive: boolean }) {
  const [books, setBooks] = useState([
    { id: 'b1', title: "O'tkan kunlar", author: 'Abdulla Qodiriy', isbn: '978-9943-01-001', copies: 10, available: 9 },
    { id: 'b2', title: 'Shum bola', author: "G'afur G'ulom", isbn: '978-9943-01-002', copies: 8, available: 8 },
    { id: 'b3', title: 'Sariq devni minib', author: "Xudoyberdi To'xtaboyev", isbn: '978-9943-01-003', copies: 12, available: 12 },
  ]);

  useEffect(() => {
    if (!isLive) return;
    api.library.books().then((res) => setBooks(res.map((b) => ({ ...b, author: b.author ?? '', isbn: b.isbn ?? '' })))).catch(() => {});
  }, [isLive]);

  return (
    <section className="card">
      <h2 style={{ fontSize: '1.15rem', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
        <BookMarked size={18} /> Kutubxona
      </h2>
      <div className="table-wrapper" tabIndex={0} role="region" aria-label="Kutubxona katalogi">
        <table className="grade-table">
          <thead>
            <tr><th>Kitob nomi</th><th>Muallif</th><th>ISBN</th><th>Jami</th><th>Mavjud</th></tr>
          </thead>
          <tbody>
            {books.map((b) => (
              <tr key={b.id}>
                <th>{b.title}</th>
                <td>{b.author}</td>
                <td style={{ fontFamily: 'ui-monospace, monospace' }}>{b.isbn}</td>
                <td>{b.copies}</td>
                <td><span className={`badge ${b.available > 0 ? 'badge-green' : 'badge-red'}`}>{b.available}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function TasksTab({ isLive }: { isLive: boolean }) {
  const [summary, setSummary] = useState({ inProgress: 2, overdue: 1, done: 1 });
  const [assignees, setAssignees] = useState([
    { name: 'Alieva Dilnoza', total: 2, done: 0 },
    { name: 'Rahimov Jasur', total: 2, done: 1 },
  ]);
  const [tasks, setTasks] = useState([
    { id: 't1', title: '305-xona proyektorini tuzatish', status: 'OVERDUE', dueDate: '2026-12-28', assigneeName: 'Rahimov Jasur' },
    { id: 't2', title: 'Oshxona menyusini tasdiqlash', status: 'IN_PROGRESS', dueDate: '2026-12-31', assigneeName: 'Alieva Dilnoza' },
    { id: 't3', title: 'Kutubxona hisobotini topshirish', status: 'DONE', dueDate: '2026-12-27', assigneeName: 'Rahimov Jasur' },
  ]);

  const load = async () => {
    if (!isLive) return;
    try {
      const res = await api.tasks.list();
      setSummary(res.summary);
      setAssignees(res.assignees);
      setTasks(res.tasks.map((t) => ({ id: t.id, title: t.title, status: t.status, dueDate: t.dueDate.slice(0, 10), assigneeName: `${t.assignee.lastName} ${t.assignee.firstName}` })));
    } catch {
      // keep demo
    }
  };

  useEffect(() => {
    void load();
  }, [isLive]);

  return (
    <section className="card">
      <h2 style={{ fontSize: '1.15rem', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
        <CheckSquare size={18} /> Menejer — Xodimlar vazifalari
      </h2>

      <div className="kpi-grid" style={{ marginBottom: 14 }}>
        <div className="lesson-pill"><div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{summary.inProgress}</div><div className="kpi-label">Jarayonda</div></div>
        <div className="lesson-pill"><div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#ef4444' }}>{summary.overdue}</div><div className="kpi-label">Muddati o&apos;tgan</div></div>
        <div className="lesson-pill"><div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#10b981' }}>{summary.done}</div><div className="kpi-label">Bajarildi</div></div>
      </div>

      <div className="two-col">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {tasks.map((t) => (
            <div key={t.id} className="lesson-pill" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div>
                <strong>{t.title}</strong>
                <div className="field-hint">{t.assigneeName} · Muddat: {t.dueDate}</div>
              </div>
              <button
                type="button"
                className={`btn-secondary ${t.status === 'DONE' ? 'active' : ''}`}
                style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                onClick={async () => {
                  const next = t.status === 'DONE' ? 'IN_PROGRESS' : 'DONE';
                  if (isLive) { await api.tasks.updateStatus(t.id, next); await load(); }
                  else setTasks((prev) => prev.map((x) => x.id === t.id ? { ...x, status: next } : x));
                }}
              >
                {t.status === 'DONE' ? 'Bajarildi' : t.status === 'OVERDUE' ? "Kechikkan" : 'Yakunlash'}
              </button>
            </div>
          ))}
        </div>

        <div className="lesson-pill" style={{ gap: 10 }}>
          <strong>Bajaruvchilar natijasi</strong>
          {assignees.map((a) => {
            const pct = a.total > 0 ? Math.round((a.done / a.total) * 100) : 0;
            return (
              <div key={a.name}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', marginBottom: 4 }}>
                  <span>{a.name}</span><strong>{a.done}/{a.total}</strong>
                </div>
                <div style={{ height: 8, background: 'var(--surface)', borderRadius: 999, overflow: 'hidden' }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: '#10b981', borderRadius: 999 }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
