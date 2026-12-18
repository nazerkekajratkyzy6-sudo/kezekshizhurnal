'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLang } from '../../components/AppProviders';
import { api, ApiError } from '@/lib/client';
import { t } from '@/lib/i18n';

interface RosterStudent {
  id: number;
  rollNo: number;
  fullName: string;
  homeSchooling: boolean;
  needsReview: boolean;
}
interface RosterClass {
  id: number;
  name: string;
  teacherName: string | null;
  needsReview: boolean;
  students: RosterStudent[];
}

export default function RosterPage() {
  const { L, lang } = useLang();
  const [classes, setClasses] = useState<RosterClass[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [newName, setNewName] = useState<Record<number, string>>({});

  useEffect(() => {
    api<{ classes: RosterClass[] }>('/api/roster')
      .then((r) => setClasses(r.classes))
      .catch((e: unknown) => setError(e instanceof ApiError && e.code === 'not_configured' ? L.notConfigured : L.serverError));
    // Загрузка при открытии страницы.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Сохранение по уходу из поля. Ошибка показывает предупреждение, данные не сбрасываются.
  async function send(path: string, method: string, body: unknown) {
    setStatus(L.saving);
    try {
      await api(path, { method, json: body });
      setStatus(L.saved);
    } catch {
      setStatus(L.unsavedWarning);
    }
  }

  async function addStudent(classId: number) {
    const name = (newName[classId] ?? '').trim();
    if (!name) return;
    setStatus(L.saving);
    try {
      await api(`/api/roster/classes/${classId}/students`, { method: 'POST', json: { fullName: name } });
      const r = await api<{ classes: RosterClass[] }>('/api/roster');
      setClasses(r.classes);
      setNewName((prev) => ({ ...prev, [classId]: '' }));
      setStatus(L.saved);
    } catch {
      setStatus(L.unsavedWarning);
    }
  }

  function patchLocalClass(id: number, patch: Partial<RosterClass>) {
    setClasses((prev) => prev?.map((c) => (c.id === id ? { ...c, ...patch } : c)) ?? prev);
  }
  function patchLocalStudent(classId: number, studentId: number, patch: Partial<RosterStudent>) {
    setClasses(
      (prev) =>
        prev?.map((c) =>
          c.id === classId ? { ...c, students: c.students.map((s) => (s.id === studentId ? { ...s, ...patch } : s)) } : c,
        ) ?? prev,
    );
  }

  if (error) return <div className="error">{error}</div>;
  if (!classes) return <p className="muted">{L.loading}</p>;

  return (
    <>
      <Link href="/settings" className="btn">
        ‹ {L.back}
      </Link>
      <h1>{L.rosterCheck}</h1>
      <p className="muted">{L.rosterCheckHint}</p>
      <p className="muted">{status}</p>

      {classes.map((c) => (
        <details key={c.id} className="card">
          <summary>
            <strong>{c.name}</strong> — {c.teacherName ?? t(lang).teacherUnknown}
            {c.needsReview && <span className="badge badge-warn">{L.needsReviewNote}</span>}
          </summary>
          <div className="field" style={{ marginTop: 10 }}>
            <label htmlFor={`cn-${c.id}`}>{L.classCol}</label>
            <input
              id={`cn-${c.id}`}
              type="text"
              value={c.name}
              onChange={(e) => patchLocalClass(c.id, { name: e.target.value })}
              onBlur={() => send(`/api/roster/classes/${c.id}`, 'PATCH', { name: c.name })}
            />
          </div>
          <div className="field">
            <label htmlFor={`ct-${c.id}`}>{L.teacher}</label>
            <input
              id={`ct-${c.id}`}
              type="text"
              value={c.teacherName ?? ''}
              placeholder={L.teacherUnknown}
              onChange={(e) => patchLocalClass(c.id, { teacherName: e.target.value || null })}
              onBlur={() => send(`/api/roster/classes/${c.id}`, 'PATCH', { teacherName: c.teacherName ?? null })}
            />
          </div>
          <label className="row" style={{ color: 'inherit', fontSize: 15 }}>
            <input
              type="checkbox"
              checked={!c.needsReview}
              onChange={(e) => {
                patchLocalClass(c.id, { needsReview: !e.target.checked });
                send(`/api/roster/classes/${c.id}`, 'PATCH', { needsReview: !e.target.checked });
              }}
            />
            {L.markReviewed}
          </label>

          <h2>{L.nameCol}</h2>
          {c.students.map((s) => (
            <div key={s.id} className="field">
              <div className="row">
                <span className="muted" style={{ width: 28 }}>
                  {s.rollNo}
                </span>
                <input
                  type="text"
                  aria-label={`${s.rollNo}`}
                  className="grow"
                  value={s.fullName}
                  onChange={(e) => patchLocalStudent(c.id, s.id, { fullName: e.target.value })}
                  onBlur={() => send(`/api/roster/students/${s.id}`, 'PATCH', { fullName: s.fullName })}
                />
              </div>
              <div className="row muted" style={{ fontSize: 14 }}>
                <label className="row" style={{ color: 'inherit', fontSize: 14 }}>
                  <input
                    type="checkbox"
                    checked={!s.needsReview}
                    onChange={(e) => {
                      patchLocalStudent(c.id, s.id, { needsReview: !e.target.checked });
                      send(`/api/roster/students/${s.id}`, 'PATCH', { needsReview: !e.target.checked });
                    }}
                  />
                  {L.markReviewed}
                </label>
                <label className="row" style={{ color: 'inherit', fontSize: 14 }}>
                  <input
                    type="checkbox"
                    checked={s.homeSchooling}
                    onChange={(e) => {
                      patchLocalStudent(c.id, s.id, { homeSchooling: e.target.checked });
                      send(`/api/roster/students/${s.id}`, 'PATCH', { homeSchooling: e.target.checked });
                    }}
                  />
                  {L.homeSchooling}
                </label>
              </div>
            </div>
          ))}
          <div className="field">
            <div className="row">
              <input
                type="text"
                className="grow"
                aria-label={L.addStudent}
                placeholder={L.addStudentPlaceholder}
                value={newName[c.id] ?? ''}
                onChange={(e) => setNewName((prev) => ({ ...prev, [c.id]: e.target.value }))}
              />
              <button type="button" className="btn btn-soft" onClick={() => addStudent(c.id)}>
                {L.addStudent}
              </button>
            </div>
          </div>
        </details>
      ))}
    </>
  );
}
