'use client';

import React, { useEffect, useState } from 'react';
import { api } from '@/lib/api';

interface RoleDto {
  id: string;
  slug: string;
  nameUzLatn: string;
  nameUzCyrl: string;
  nameRu: string;
  nameEn: string;
  isSystem: boolean;
  userCount: number;
  permissions: string[];
}

const MATRIX_MODULES = [
  { code: 'analytics', label: 'Analitika' },
  { code: 'users', label: 'Foydalanuvchilar' },
  { code: 'credentials', label: 'Login va parol' },
  { code: 'data_entry', label: "Ma'lumot kiritish" },
  { code: 'timetable', label: 'Dars jadvali' },
  { code: 'attendance', label: 'Davomat' },
  { code: 'grades', label: 'Sinf jurnali' },
  { code: 'homework', label: 'Uyga vazifa' },
  { code: 'notes', label: 'Izohlar va ball' },
  { code: 'report_cards', label: 'Tabel va Hisobot' },
  { code: 'finance', label: 'Moliya' },
  { code: 'kitchen', label: 'Oshxona' },
  { code: 'warehouse', label: 'Ombor' },
  { code: 'audit', label: 'Amallar tarixi' },
];

const ACTIONS = ['view', 'create', 'edit', 'delete'] as const;

const OFFLINE_ROLES: RoleDto[] = [
  {
    id: 'r-teacher',
    slug: 'teacher',
    nameUzLatn: 'Ustoz',
    nameUzCyrl: 'Устоз',
    nameRu: 'Учитель',
    nameEn: 'Teacher',
    isSystem: true,
    userCount: 8,
    permissions: ['grades:view', 'grades:create', 'grades:edit', 'attendance:view', 'attendance:create', 'homework:view', 'homework:create', 'notes:view', 'notes:create', 'timetable:view'],
  },
  {
    id: 'r-deputy',
    slug: 'deputy',
    nameUzLatn: "O'rinbosar",
    nameUzCyrl: 'Ўринбосар',
    nameRu: 'Завуч',
    nameEn: 'Deputy',
    isSystem: true,
    userCount: 1,
    permissions: ['analytics:view', 'data_entry:view', 'data_entry:create', 'timetable:view', 'timetable:edit', 'credentials:view', 'credentials:create'],
  },
];

export function RolesTab({ isLive }: { isLive: boolean }) {
  const [roles, setRoles] = useState<RoleDto[]>(OFFLINE_ROLES);
  const [selectedId, setSelectedId] = useState<string>(OFFLINE_ROLES[0].id);
  const [draftPerms, setDraftPerms] = useState<Set<string>>(new Set(OFFLINE_ROLES[0].permissions));
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Create custom role
  const [showCreate, setShowCreate] = useState(false);
  const [uzLatn, setUzLatn] = useState('');
  const [uzCyrl, setUzCyrl] = useState('');
  const [ru, setRu] = useState('');
  const [en, setEn] = useState('');

  const loadRoles = async () => {
    if (!isLive) return;
    try {
      const data = await api.roles.list();
      setRoles(data);
      if (data.length > 0) {
        const pick = data.find((r) => r.id === selectedId) ?? data[0];
        setSelectedId(pick.id);
        setDraftPerms(new Set(pick.permissions));
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Yuklashda xato');
    }
  };

  useEffect(() => {
    void loadRoles();
  }, [isLive]);

  const selectRole = (r: RoleDto) => {
    setSelectedId(r.id);
    setDraftPerms(new Set(r.permissions));
    setMsg('');
    setErr('');
  };

  const togglePerm = (code: string) => {
    setDraftPerms((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const handleSave = async () => {
    setErr('');
    setMsg('');
    const list = Array.from(draftPerms);
    try {
      if (isLive) {
        await api.roles.updatePermissions(selectedId, list);
        await loadRoles();
      }
      setMsg('Rol ruxsatlari saqlandi!');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Saqlashda xato');
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLive || !uzLatn.trim()) {
      setErr('Live API rejimida rol yaratish mumkin');
      return;
    }
    try {
      await api.roles.create({
        slug: uzLatn.trim().toLowerCase().replace(/\s+/g, '_'),
        nameUzLatn: uzLatn.trim(),
        nameUzCyrl: uzCyrl.trim() || uzLatn.trim(),
        nameRu: ru.trim() || uzLatn.trim(),
        nameEn: en.trim() || uzLatn.trim(),
        permissions: [],
      });
      setUzLatn('');
      setUzCyrl('');
      setRu('');
      setEn('');
      setShowCreate(false);
      setMsg('Yangi rol qo\'shildi!');
      await loadRoles();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Rol yaratishda xato');
    }
  };

  return (
    <section className="card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <div>
          <h2 style={{ fontSize: '1.15rem' }}>Rollar va huquqlar</h2>
          <p className="field-hint">Har bir rol uchun CRUD ruxsatlarini belgilang.</p>
        </div>
        <button type="button" className="btn-secondary" onClick={() => setShowCreate((s) => !s)}>
          + Yangi rol
        </button>
      </div>

      {msg && <div className="alert-box alert-success" style={{ marginBottom: 12 }}>{msg}</div>}
      {err && <div className="alert-box alert-error" style={{ marginBottom: 12 }}>{err}</div>}

      {showCreate && (
        <form onSubmit={handleCreateRole} className="lesson-pill" style={{ gap: 10, marginBottom: 14 }}>
          <strong>Yangi rol (4 tilda)</strong>
          <div className="form-grid">
            <input className="text-input" placeholder="O'zbek (lotin): Kutubxonachi" value={uzLatn} onChange={(e) => setUzLatn(e.target.value)} required />
            <input className="text-input" placeholder="Ўзбек (кирилл): Кутубхоначи" value={uzCyrl} onChange={(e) => setUzCyrl(e.target.value)} />
            <input className="text-input" placeholder="Русский: Библиотекарь" value={ru} onChange={(e) => setRu(e.target.value)} />
            <input className="text-input" placeholder="English: Librarian" value={en} onChange={(e) => setEn(e.target.value)} />
          </div>
          <button type="submit" className="btn-primary" style={{ alignSelf: 'flex-start' }}>Rolni qo&apos;shish</button>
        </form>
      )}

      <div className="sub-tabs">
        {roles.map((r) => (
          <button
            key={r.id}
            type="button"
            className={`btn-secondary ${r.id === selectedId ? 'active' : ''}`}
            onClick={() => selectRole(r)}
          >
            {r.nameUzLatn} ({r.userCount})
          </button>
        ))}
      </div>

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
            {MATRIX_MODULES.map((m) => (
              <tr key={m.code}>
                <th>{m.label}</th>
                {ACTIONS.map((a) => {
                  const code = `${m.code}:${a}`;
                  return (
                    <td key={a}>
                      <input
                        type="checkbox"
                        aria-label={`${m.label} ${a}`}
                        checked={draftPerms.has(code)}
                        onChange={() => togglePerm(code)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" className="btn-primary" onClick={handleSave}>
          Ruxsatlarni saqlash
        </button>
      </div>
    </section>
  );
}
