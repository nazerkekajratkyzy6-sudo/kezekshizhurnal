'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useLang } from '../../components/AppProviders';
import { api, ApiError, createQueue, formatDay, shiftDay } from '@/lib/client';
import { REASONS, type Reason } from '@/lib/config';
import { buildWhatsappClassText, whatsappUrl } from '@/lib/whatsapp';
import type { Lang } from '@/lib/i18n';

interface Student {
  id: number;
  rollNo: number;
  fullName: string;
  homeSchooling: boolean;
  needsReview: boolean;
  absence: { reason: Reason; note: string | null } | null;
}
interface ClassDetail {
  id: number;
  name: string;
  teacherName: string | null;
  checkedAt: string | null;
  students: Student[];
}
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

function ClassInner() {
  const { L, lang } = useLang();
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const [day, setDay] = useState<string>(params.get('day') ?? '');
  const [data, setData] = useState<ClassDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>('idle');
  const [sheet, setSheet] = useState<Student | null>(null);
  const [sheetReason, setSheetReason] = useState<Reason>('unknown');
  const [sheetNote, setSheetNote] = useState('');
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [waOpen, setWaOpen] = useState(false);
  const [waLang, setWaLang] = useState<Lang>(lang);
  const [dutyName, setDutyName] = useState('');
  const [copied, setCopied] = useState(false);
  const enqueue = useRef(createQueue()).current;

  // Язык сообщения по умолчанию следует языку интерфейса; его можно сменить отдельно.
  useEffect(() => setWaLang(lang), [lang]);

  useEffect(() => {
    if (!day) {
      api<{ day: string }>('/api/home')
        .then((h) => setDay(h.day))
        .catch(() => setError(L.serverError));
      return;
    }
    setData(null);
    api<{ class: ClassDetail }>(`/api/classes/${id}?day=${day}`)
      .then((res) => setData(res.class))
      .catch((e: unknown) => setError(e instanceof ApiError && e.code === 'not_configured' ? L.notConfigured : L.serverError));
    api<{ name: string }>(`/api/duty?day=${day}`)
      .then((res) => setDutyName(res.name))
      .catch(() => undefined);
    // Загрузка при смене класса или даты.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, day]);

  const absentees = useMemo(
    () => (data ? data.students.filter((s) => s.absence && !s.homeSchooling) : []),
    [data],
  );
  const checked = Boolean(data?.checkedAt);

  function goDay(next: string) {
    setDay(next);
    router.replace(`/classes/${id}?day=${next}`);
  }

  function openSheet(student: Student) {
    setSheet(student);
    setSheetReason(student.absence?.reason ?? 'unknown');
    setSheetNote(student.absence?.note ?? '');
    setSheetError(null);
  }

  function patchStudent(studentId: number, absence: Student['absence']) {
    setData((prev) => (prev ? { ...prev, students: prev.students.map((s) => (s.id === studentId ? { ...s, absence } : s)) } : prev));
  }

  async function applyReason() {
    if (!sheet) return;
    if (sheetReason === 'other' && !sheetNote.trim()) {
      setSheetError(L.noteRequired);
      return;
    }
    const student = sheet;
    const note = sheetNote.trim() || null;
    patchStudent(student.id, { reason: sheetReason, note });
    setSheet(null);
    setSave('saving');
    enqueue(() => api('/api/absences', { method: 'POST', json: { studentId: student.id, day, reason: sheetReason, note } }))
      .then(() => setSave('saved'))
      .catch(() => {
        setSave('error');
        patchStudent(student.id, student.absence);
      });
  }

  function removeMark() {
    if (!sheet) return;
    const student = sheet;
    patchStudent(student.id, null);
    setSheet(null);
    setSave('saving');
    enqueue(() => api('/api/absences', { method: 'DELETE', json: { studentId: student.id, day } }))
      .then(() => setSave('saved'))
      .catch(() => {
        setSave('error');
        patchStudent(student.id, student.absence);
      });
  }

  function toggleChecked() {
    if (!data) return;
    const next = !checked;
    setData({ ...data, checkedAt: next ? new Date().toISOString() : null });
    setSave('saving');
    enqueue(() => api(`/api/classes/${id}/check`, { method: 'POST', json: { day, checked: next } }))
      .then(() => setSave('saved'))
      .catch(() => {
        setSave('error');
        setData((prev) => (prev ? { ...prev, checkedAt: next ? null : new Date().toISOString() } : prev));
      });
  }

  const waText = data
    ? buildWhatsappClassText({
        lang: waLang,
        day,
        className: data.name,
        dutyName,
        checked,
        absentees: absentees.map((s) => ({
          fullName: s.fullName,
          reason: s.absence!.reason,
          note: s.absence!.note,
        })),
      })
    : '';
  const waLink = whatsappUrl(waText);
  const waTooLong = waLink.length > 4000;

  async function copyText() {
    try {
      await navigator.clipboard.writeText(waText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  if (error) return <div className="error">{error}</div>;
  if (!data || !day) return <p className="muted">{L.loading}</p>;

  const expected = data.students.filter((s) => !s.homeSchooling);
  const home = data.students.filter((s) => s.homeSchooling);

  return (
    <>
      <Link href={`/classes?day=${day}`} className="btn">
        ‹ {L.back}
      </Link>
      <div className="row" style={{ marginTop: 8, flexWrap: 'nowrap' }}>
        <button type="button" className="btn" onClick={() => goDay(shiftDay(day, -1))} aria-label={L.prevDay}>
          ‹
        </button>
        <input type="date" className="grow" style={{ minWidth: 0 }} aria-label={L.date} value={day} onChange={(e) => e.target.value && goDay(e.target.value)} />
        <button type="button" className="btn" onClick={() => goDay(shiftDay(day, 1))} aria-label={L.nextDay}>
          ›
        </button>
      </div>

      <h1>
        {data.name} <span className="muted">· {formatDay(day)}</span>
      </h1>
      <p className="muted">
        {L.teacher}: {data.teacherName ?? L.teacherUnknown}
      </p>

      <div className="row muted">
        <span>
          {save === 'saving' && L.saving}
          {save === 'saved' && <span className="ok-text">{L.saved}</span>}
          {save === 'error' && <span className="error">{L.unsavedWarning}</span>}
        </span>
      </div>

      {!checked && <div className="warn">{L.uncheckedWarning}</div>}

      <p className="muted">{L.markHint}</p>

      <div className="card" style={{ padding: 4 }}>
        {data.students.map((s) => {
          const absent = Boolean(s.absence) && !s.homeSchooling;
          return (
            <div key={s.id} className={`student${absent ? ' absent' : ''}`}>
              <span className="num">{s.rollNo}</span>
              <div className="name">
                {s.fullName}
                {s.homeSchooling && <span className="badge">{L.homeSchoolingTag}</span>}
                {absent && s.absence && <div className="reason">{L.reasons[s.absence.reason]}{s.absence.note ? ` — ${s.absence.note}` : ''}</div>}
              </div>
              {!s.homeSchooling && (
                <button
                  type="button"
                  className={`plus${absent ? ' on' : ''}`}
                  aria-label={absent ? L.edit : L.markAbsent}
                  onClick={() => openSheet(s)}
                >
                  {absent ? '✎' : '+'}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {expected.length > 0 && absentees.length === 0 && <p className="ok-text">{L.allPresent}</p>}
      {home.length > 0 && (
        <p className="muted">
          {L.homeSchoolingSection}: {home.map((s) => s.fullName).join(', ')}
        </p>
      )}

      <div className="stickybar">
        <div className="row">
          <button type="button" className={`btn grow ${checked ? 'btn-soft' : 'btn-primary'}`} onClick={toggleChecked}>
            {checked ? `${L.classCheckedBadge} — ${L.uncheckClass}` : L.checkClass}
          </button>
          <button type="button" className="btn grow" onClick={() => setWaOpen(true)}>
            {L.whatsapp}
          </button>
        </div>
      </div>

      {sheet && (
        <div className="sheet-back" role="dialog" aria-modal="true" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>
              {sheet.fullName}
            </h2>
            <p className="muted">{L.reasonTitle}</p>
            {REASONS.map((r) => (
              <button
                key={r}
                type="button"
                className={`btn choice ${sheetReason === r ? 'btn-primary' : ''}`}
                onClick={() => setSheetReason(r)}
              >
                {L.reasons[r]}
              </button>
            ))}
            <div className="field">
              <label htmlFor="note">{L.noteLabel}</label>
              <textarea id="note" value={sheetNote} onChange={(e) => setSheetNote(e.target.value)} maxLength={300} />
            </div>
            <p className="muted">{L.reasonHint}</p>
            {sheetError && <div className="error">{sheetError}</div>}
            <div className="row">
              <button type="button" className="btn btn-primary grow" onClick={applyReason}>
                {L.save}
              </button>
              <button type="button" className="btn grow" onClick={() => setSheet(null)}>
                {L.cancel}
              </button>
            </div>
            {sheet.absence && (
              <button type="button" className="btn btn-danger btn-block" style={{ marginTop: 10 }} onClick={removeMark}>
                {L.removeMark}
              </button>
            )}
          </div>
        </div>
      )}

      {waOpen && (
        <div className="sheet-back" role="dialog" aria-modal="true" onClick={() => setWaOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>{L.whatsapp}</h2>
            <div className="field">
              <label htmlFor="wa-lang">{L.lang}</label>
              <select
                id="wa-lang"
                value={waLang}
                onChange={(e) => {
                  setWaLang(e.target.value as Lang);
                }}
              >
                <option value="kz">Қазақша</option>
                <option value="ru">Русский</option>
              </select>
            </div>
            <div className="preview" aria-label={L.preview}>
              {waText}
            </div>
            <p className="muted">{L.whatsappHint}</p>
            {waTooLong && <div className="warn">{L.whatsappTooLong}</div>}
            <div className="row" style={{ marginTop: 10 }}>
              {!waTooLong && (
                <a className="btn btn-primary grow" href={waLink} target="_blank" rel="noopener noreferrer">
                  {L.openWhatsapp}
                </a>
              )}
              <button type="button" className="btn grow" onClick={copyText}>
                {copied ? L.copied : L.copy}
              </button>
              <button type="button" className="btn grow" onClick={() => setWaOpen(false)}>
                {L.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function ClassPage() {
  return (
    <Suspense fallback={<p className="muted">…</p>}>
      <ClassInner />
    </Suspense>
  );
}
