'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Bell, Calendar, CheckCircle2, Star } from 'lucide-react';

const CHILDREN = [
  {
    id: 'sevara',
    name: 'Karimova Sevara',
    className: '5-A',
    attendance: '94.4%',
    avg: '4.58',
    points: 24,
    isKids: false,
    today: [
      { subject: 'Matematika', time: '08:30', status: 'Bor', grade: '5', note: '+2 Doskada mustaqil yechdi' },
      { subject: 'Ingliz tili', time: '09:15', status: 'Hozir', grade: null, note: null },
      { subject: 'Ona tili', time: '10:00', status: 'Keyinroq', grade: null, note: null },
    ],
  },
  {
    id: 'amir',
    name: 'Karimov Amir',
    className: '1-A',
    attendance: '97.6%',
    avg: '4.15',
    points: 13,
    isKids: true,
    today: [
      { subject: 'Alifbe', time: '08:30', status: 'Bor', grade: '5', note: '+1 Chiroyli o\'qidi' },
      { subject: 'Matematika', time: '09:15', status: 'Bor', grade: '5', note: '+2 Barcha misollarni yechdi' },
    ],
  },
];

export default function TelegramMiniAppPage() {
  const [selectedId, setSelectedId] = useState('sevara');
  const child = CHILDREN.find((c) => c.id === selectedId) ?? CHILDREN[0];

  return (
    <div className="tg-shell" data-role="parent">
      <header className="role-banner" style={{ padding: '16px 18px' }}>
        <div>
          <div className="role-banner-sub">MaktabOS · Telegram Mini App</div>
          <h1 style={{ fontSize: '1.25rem' }}>Assalomu alaykum, Nodira</h1>
        </div>
        <Bell size={20} />
      </header>

      {/* Child Switcher */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {CHILDREN.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`btn-secondary ${c.id === selectedId ? 'active' : ''}`}
            onClick={() => setSelectedId(c.id)}
          >
            {c.name.split(' ')[1]}, {c.className}
          </button>
        ))}
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        <div className="card" style={{ padding: 12, textAlign: 'center' }}>
          <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{child.attendance}</div>
          <div className="kpi-label">Davomat</div>
        </div>
        <div className="card" style={{ padding: 12, textAlign: 'center' }}>
          <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{child.avg}</div>
          <div className="kpi-label">O&apos;rtacha</div>
        </div>
        <div className="card" style={{ padding: 12, textAlign: 'center' }}>
          <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{child.points}</div>
          <div className="kpi-label">{child.isKids ? 'Yulduz' : 'Ball'}</div>
        </div>
      </div>

      {/* Kids Mode shortcut for 0-4 */}
      {child.isKids && (
        <div className="kids-hero" style={{ padding: 16 }}>
          <div>
            <strong>{child.name}ning Bola ekrani</strong>
            <div style={{ fontSize: '0.82rem', opacity: 0.9 }}>Yulduzlar, sertifikatlar, yutuqlar</div>
          </div>
          <Star size={26} fill="#fff" color="#fff" />
        </div>
      )}

      {/* Daily Diary */}
      <section className="card" style={{ padding: 14 }}>
        <h2 style={{ fontSize: '1rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Calendar size={16} /> Bugungi kundalik
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {child.today.map((lesson) => (
            <div key={lesson.subject} className="lesson-pill">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{lesson.subject}</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <span className="badge badge-blue">{lesson.status}</span>
                  {lesson.grade && <span className="badge badge-green">Baho: {lesson.grade}</span>}
                </div>
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{lesson.time}</div>
              {lesson.note && (
                <div style={{ fontSize: '0.82rem', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <CheckCircle2 size={14} color="#10b981" /> {lesson.note}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <Link href="/" className="btn-primary" style={{ textAlign: 'center', textDecoration: 'none' }}>
        To&apos;liq Veb-portalni ochish
      </Link>
    </div>
  );
}
