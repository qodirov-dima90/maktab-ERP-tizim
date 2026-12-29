'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, KeyRound, RefreshCw } from 'lucide-react';
import { api, downloadCsvFile } from '@/lib/api';

interface UserRow {
  id: string;
  login: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  lastLoginAt: string | null;
  mustChangePassword: boolean;
  roles: Array<{ role: { slug: string; nameUzLatn: string } }>;
  studentProfile: {
    studentCode: string;
    schoolClass: { id: string; name: string; gradeLevel: number } | null;
  } | null;
}

interface IssuedCred {
  fullName: string;
  className: string;
  login: string;
  tempPassword: string;
}

const OFFLINE_USERS: UserRow[] = [
  { id: 'u1', login: 'abdullayev.sardor', firstName: 'Sardor', lastName: 'Abdullayev', phone: null, lastLoginAt: '2026-12-22T04:33:00Z', mustChangePassword: false, roles: [{ role: { slug: 'student', nameUzLatn: "O'quvchi" } }], studentProfile: { studentCode: '26-0001', schoolClass: { id: 'c1', name: '5-A', gradeLevel: 5 } } },
  { id: 'u2', login: 'ergasheva.madina', firstName: 'Madina', lastName: 'Ergasheva', phone: null, lastLoginAt: null, mustChangePassword: true, roles: [{ role: { slug: 'student', nameUzLatn: "O'quvchi" } }], studentProfile: { studentCode: '26-0002', schoolClass: { id: 'c1', name: '5-A', gradeLevel: 5 } } },
  { id: 'u3', login: 'hasanov.bobur', firstName: 'Bobur', lastName: 'Hasanov', phone: null, lastLoginAt: null, mustChangePassword: true, roles: [{ role: { slug: 'student', nameUzLatn: "O'quvchi" } }], studentProfile: { studentCode: '26-0003', schoolClass: { id: 'c1', name: '5-A', gradeLevel: 5 } } },
  { id: 'u4', login: 'karimov.amir', firstName: 'Amir', lastName: 'Karimov', phone: null, lastLoginAt: null, mustChangePassword: true, roles: [{ role: { slug: 'student', nameUzLatn: "O'quvchi" } }], studentProfile: { studentCode: '26-0101', schoolClass: { id: 'c2', name: '1-A', gradeLevel: 1 } } },
  { id: 'u5', login: 'otaona', firstName: 'Nodira', lastName: 'Karimova', phone: '+998901110001', lastLoginAt: '2026-12-28T08:00:00Z', mustChangePassword: false, roles: [{ role: { slug: 'parent', nameUzLatn: 'Ota-ona' } }], studentProfile: null },
  { id: 'u6', login: 'ustoz', firstName: 'Dilnoza', lastName: 'Alieva', phone: '+998902220010', lastLoginAt: '2026-12-28T07:55:00Z', mustChangePassword: false, roles: [{ role: { slug: 'teacher', nameUzLatn: 'Ustoz' } }], studentProfile: null },
];

export function CredentialsTab({ isLive }: { isLive: boolean }) {
  const [roleFilter, setRoleFilter] = useState<'student' | 'parent' | 'teacher' | ''>('student');
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<UserRow[]>(OFFLINE_USERS);
  const [includeKids, setIncludeKids] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [issuedList, setIssuedList] = useState<IssuedCred[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const loadUsers = async () => {
    if (!isLive) return;
    try {
      const data = await api.users.list({
        role: roleFilter || undefined,
        search: search || undefined,
      });
      setUsers(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yuklashda xato');
    }
  };

  useEffect(() => {
    void loadUsers();
  }, [isLive, roleFilter]);

  const visibleUsers = users.filter((u) => {
    const matchRole = !roleFilter || u.roles.some((r) => r.role.slug === roleFilter);
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      `${u.lastName} ${u.firstName} ${u.login}`.toLowerCase().includes(q);
    return matchRole && matchSearch;
  });

  const withoutLoginCount = visibleUsers.filter((u) => {
    if (u.lastLoginAt) return false;
    if (!includeKids && u.studentProfile?.schoolClass && u.studentProfile.schoolClass.gradeLevel <= 4) {
      return false;
    }
    return true;
  }).length;

  const handleBulkIssue = async () => {
    setBusy(true);
    setError('');
    try {
      if (isLive) {
        const res = await api.users.bulkIssue({ includeKidsGrades: includeKids });
        setIssuedList(res.issued);
        await loadUsers();
      } else {
        const mockIssued = visibleUsers
          .filter((u) => !u.lastLoginAt && (includeKids || !u.studentProfile?.schoolClass || u.studentProfile.schoolClass.gradeLevel > 4))
          .map((u) => ({
            fullName: `${u.lastName} ${u.firstName}`,
            className: u.studentProfile?.schoolClass?.name ?? '',
            login: u.login,
            tempPassword: Math.random().toString(36).slice(2, 10),
          }));
        setIssuedList(mockIssued);
      }
      dialogRef.current?.showModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Parol berishda xato');
    } finally {
      setBusy(false);
    }
  };

  const handleSingleReset = async (u: UserRow) => {
    setError('');
    try {
      if (isLive) {
        const res = await api.users.resetPassword(u.id);
        setIssuedList([
          {
            fullName: `${u.lastName} ${u.firstName}`,
            className: u.studentProfile?.schoolClass?.name ?? '',
            login: res.login,
            tempPassword: res.tempPassword,
          },
        ]);
      } else {
        setIssuedList([
          {
            fullName: `${u.lastName} ${u.firstName}`,
            className: u.studentProfile?.schoolClass?.name ?? '',
            login: u.login,
            tempPassword: Math.random().toString(36).slice(2, 10),
          },
        ]);
      }
      dialogRef.current?.showModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Parolni tiklashda xato');
    }
  };

  return (
    <section className="card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: '1.15rem' }}>Login va parollar</h2>
          <p className="field-hint">
            Parol faqat berilgan paytda ko&apos;rinadi. Birinchi kirishda foydalanuvchi uni almashtiradi.
          </p>
        </div>
        <button
          type="button"
          className="btn-primary"
          disabled={busy || withoutLoginCount === 0}
          onClick={handleBulkIssue}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <KeyRound size={16} />
          Logini yo&apos;qlarga berish: {withoutLoginCount}
        </button>
      </div>

      <div className="alert-box alert-info" style={{ marginBottom: 12 }}>
        0–4-sinf o&apos;quvchisiga odatda login berilmaydi: u ota-onasining telefonidan (Bola ekrani) kiradi.
        <label style={{ marginLeft: 12, display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
          <input
            type="checkbox"
            checked={includeKids}
            onChange={(e) => setIncludeKids(e.target.checked)}
          />
          0–4-sinflarni ham qo&apos;shish
        </label>
      </div>

      {error && <div className="alert-box alert-error" style={{ marginBottom: 12 }}>{error}</div>}

      <div className="sub-tabs">
        {([
          ['student', "O'quvchilar"],
          ['parent', 'Ota-onalar'],
          ['teacher', 'Xodimlar / Ustozlar'],
          ['', 'Hammasi'],
        ] as const).map(([val, label]) => (
          <button
            key={val || 'all'}
            type="button"
            className={`btn-secondary ${roleFilter === val ? 'active' : ''}`}
            onClick={() => setRoleFilter(val)}
          >
            {label}
          </button>
        ))}

        <input
          type="search"
          className="text-input"
          style={{ maxWidth: 260, marginLeft: 'auto' }}
          placeholder="Qidirish..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="table-wrapper" tabIndex={0} role="region" aria-label="Login va parollar">
        <table className="grade-table">
          <thead>
            <tr>
              <th>F.I.Sh.</th>
              <th>Sinf / Rol</th>
              <th>Login</th>
              <th>Holat</th>
              <th>Amal</th>
            </tr>
          </thead>
          <tbody>
            {visibleUsers.map((u) => {
              const isKids = Boolean(u.studentProfile?.schoolClass && u.studentProfile.schoolClass.gradeLevel <= 4);
              return (
                <tr key={u.id}>
                  <th>{u.lastName} {u.firstName}</th>
                  <td>{u.studentProfile?.schoolClass?.name || u.roles.map((r) => r.role.nameUzLatn).join(', ')}</td>
                  <td style={{ fontFamily: 'ui-monospace, monospace' }}>{u.login}</td>
                  <td>
                    {u.lastLoginAt && !u.mustChangePassword ? (
                      <span className="badge badge-green">O&apos;z paroli bor</span>
                    ) : isKids ? (
                      <span className="badge badge-blue">Ota-ona telefonidan</span>
                    ) : (
                      <span className="badge badge-red">Vaqtinchalik / Kirmagan</span>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '5px 10px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      onClick={() => handleSingleReset(u)}
                    >
                      <RefreshCw size={13} /> Tiklash
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Native Modal Dialog displaying one-time generated passwords */}
      <dialog
        ref={dialogRef}
        className="maktab-dialog"
        style={{ width: 'min(640px, calc(100vw - 24px))' }}
        aria-labelledby="creds-dialog-title"
        onClose={() => {
          if (dialogRef.current) dialogRef.current.returnValue = '';
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 id="creds-dialog-title" style={{ fontSize: '1.15rem', fontWeight: 800 }}>
            Bir martalik parollar ({issuedList.length})
          </h1>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => dialogRef.current?.close()}
          >
            Yopish
          </button>
        </div>

        <p className="alert-box alert-info">
          Ushbu parollar faqat hozir ko&apos;rsatiladi. CSV qilib saqlab oling yoki nusxalang.
        </p>

        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Yaratilgan parollar">
          <table className="grade-table">
            <thead>
              <tr>
                <th>F.I.Sh.</th>
                <th>Sinf</th>
                <th>Login</th>
                <th>Vaqtinchalik parol</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {issuedList.map((c) => (
                <tr key={c.login}>
                  <th>{c.fullName}</th>
                  <td>{c.className || '—'}</td>
                  <td style={{ fontFamily: 'ui-monospace, monospace' }}>{c.login}</td>
                  <td style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 800 }}>{c.tempPassword}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '4px 8px' }}
                      onClick={() => {
                        navigator.clipboard?.writeText(`Login: ${c.login}\nParol: ${c.tempPassword}`);
                        setCopiedId(c.login);
                        setTimeout(() => setCopiedId(null), 1200);
                      }}
                    >
                      <Copy size={13} /> {copiedId === c.login ? 'OK' : ''}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button
            type="button"
            className="btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            onClick={() =>
              downloadCsvFile(
                'maktabos-login-parollar.csv',
                ['F.I.Sh.', 'Sinf', 'Login', 'Vaqtinchalik parol'],
                issuedList.map((i) => [i.fullName, i.className, i.login, i.tempPassword]),
              )
            }
          >
            <Download size={15} /> Excel (CSV) yuklab olish
          </button>
        </div>
      </dialog>
    </section>
  );
}
