'use client';

import { useEffect, useState } from 'react';
import { useLang } from '../components/AppProviders';
import { api, ApiError, createQueue, formatDay } from '@/lib/client';
import { REASONS, type Reason } from '@/lib/config';
import { t, type Lang } from '@/lib/i18n';
import { spanText, type ReportModel } from '@/lib/report';
import { whatsappUrl } from '@/lib/whatsapp';

interface ClassOption {
  id: number;
  name: string;
}

export default function ReportsPage() {
  const { L, lang } = useLang();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [classId, setClassId] = useState('');
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [reporter, setReporter] = useState('');
  const [exportLang, setExportLang] = useState<Lang>(lang);
  const [model, setModel] = useState<ReportModel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [enqueue] = useState(() => createQueue());

  // Язык отчёта по умолчанию следует языку интерфейса; его можно сменить отдельно.
  useEffect(() => setExportLang(lang), [lang]);

  useEffect(() => {
    api<{ day: string; classes: ClassOption[] }>('/api/classes')
      .then((res) => {
        setClasses(res.classes);
        setFrom(res.day);
        setTo(res.day);
      })
      .catch((e: unknown) => setError(e instanceof ApiError && e.code === 'not_configured' ? L.notConfigured : L.serverError));
    api<{ dutyName: string }>('/api/home')
      .then((h) => setReporter(h.dutyName))
      .catch(() => undefined);
    // Первичная загрузка списка классов, даты и имени дежурного.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function filterQuery(): string {
    const qs = new URLSearchParams({ from, to });
    if (classId) qs.set('classId', classId);
    return qs.toString();
  }

  function exportQuery(): string {
    return `${filterQuery()}&reporter=${encodeURIComponent(reporter.trim())}&lang=${exportLang}`;
  }

  async function show() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await enqueue(() => api<{ model: ReportModel }>(`/api/reports?${filterQuery()}`));
      setModel(res.model);
    } catch {
      setModel(null);
      setError(L.serverError);
    } finally {
      setBusy(false);
    }
  }

  async function fetchText(): Promise<string> {
    const res = await fetch(`/api/reports/txt?${exportQuery()}`, { credentials: 'same-origin', cache: 'no-store' });
    if (!res.ok) throw new Error('txt');
    return res.text();
  }

  async function copyTxt() {
    if (!reporter.trim()) {
      setError(L.reporterRequired);
      return;
    }
    try {
      await navigator.clipboard.writeText(await fetchText());
      setMessage(L.copied);
    } catch {
      setError(L.serverError);
    }
  }

  async function sendWhatsapp() {
    if (!reporter.trim()) {
      setError(L.reporterRequired);
      return;
    }
    try {
      const url = whatsappUrl(await fetchText());
      if (url.length > 4000) {
        setError(L.whatsappTooLong);
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      setError(L.serverError);
    }
  }

  const E = t(exportLang);
  const hasData = model ? model.absentChecked + model.absentPreliminary > 0 : false;

  return (
    <>
      <h1>{L.reports}</h1>

      <div className="card">
        <div className="row">
          <div className="grow field">
            <label htmlFor="from">{L.reportFrom}</label>
            <input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="grow field">
            <label htmlFor="to">{L.reportTo}</label>
            <input id="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="cls">{L.classFilter}</label>
          <select id="cls" value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">{L.allClasses}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="btn btn-primary btn-block" onClick={show} disabled={busy || !from || !to}>
          {L.showReport}
        </button>
      </div>

      {error && <div className="error">{error}</div>}
      {message && <div className="ok-text">{message}</div>}

      {model && !hasData && model.kind === 'period' && <p className="muted">{L.noData}</p>}

      {model && (model.kind === 'day' || hasData) && (
        <div className="card">
          <p className={model.incomplete ? 'warn' : 'ok-text'} style={{ margin: 0 }}>
            {model.incomplete ? L.incomplete : L.complete}
          </p>
          {model.kind === 'day' ? (
            <>
              <p>
                {L.checkedCountLabel}: {model.checkedClasses} / {model.classesInScope}
              </p>
              <p>
                {L.presentLabel}: {model.presentChecked ?? 0}
              </p>
              <p>
                {L.absentLabel}: {model.absentChecked}
              </p>
              <p>
                {L.prelimLabel}: {model.absentPreliminary}
              </p>
              {model.unchecked.length > 0 && (
                <p className="muted">
                  {L.uncheckedClassesLabel}: {model.unchecked.map((u) => u.className).join(', ')}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="muted">{L.reportPeriodNote}</p>
              <p>
                {L.uniqueStudents}: {model.uniqueStudents}
              </p>
              <p>
                {L.studentDays}: {model.studentDays}
              </p>
              {model.absentPreliminary > 0 && (
                <p>
                  {L.prelimLabel}: {model.absentPreliminary}
                </p>
              )}
            </>
          )}
          <p>
            {L.byReason}:{' '}
            {REASONS.map((r: Reason) => `${L.reasons[r]} — ${model.byReason[r]}`).join('; ')}
          </p>

          <h2>{L.details}</h2>
          {model.kind === 'period' ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{L.classCol}</th>
                    <th>{L.teacherCol}</th>
                    <th>{L.nameCol}</th>
                    <th>{L.dateCol}</th>
                    <th>{L.totalDaysLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {model.blocks.flatMap((b) =>
                    b.students.map((st) => (
                      <tr key={`${b.classId}-${st.studentId}`}>
                        <td>{b.className}</td>
                        <td>{b.teacher ?? L.teacherUnknown}</td>
                        <td>{st.fullName}</td>
                        <td>
                          {st.spans.map((sp) => (
                            <div key={`${sp.from}-${sp.reason}`}>{spanText(sp, L.reasons[sp.reason])}</div>
                          ))}
                        </td>
                        <td>{st.totalDays}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{L.classCol}</th>
                  <th>{L.nameCol}</th>
                  <th>{L.reasonCol}</th>
                </tr>
              </thead>
              <tbody>
                {model.blocks.flatMap((b) =>
                  b.rows.map((r) => (
                    <tr key={`${b.classId}-${r.day}-${r.studentId}`}>
                      <td>{b.className}</td>
                      <td>
                        {r.fullName}
                        {!r.checked && <span className="badge badge-warn">{L.uncheckedShort}</span>}
                      </td>
                      <td>
                        {L.reasons[r.reason]}
                        {r.note ? ` — ${r.note}` : ''}
                      </td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>{L.exportLang}</h2>
        <div className="field">
          <label htmlFor="reporter">{L.reporter}</label>
          <input
            id="reporter"
            type="text"
            value={reporter}
            placeholder={L.dutyNamePlaceholder}
            onChange={(e) => setReporter(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="exlang">{L.lang}</label>
          <select id="exlang" value={exportLang} onChange={(e) => setExportLang(e.target.value as Lang)}>
            <option value="kz">Қазақша</option>
            <option value="ru">Русский</option>
          </select>
        </div>
        <div className="row">
          {reporter.trim() ? (
            <>
              <a className="btn btn-primary grow" href={`/api/reports/docx?${exportQuery()}`}>
                {E.downloadDocx}
              </a>
              <a className="btn grow" href={`/api/reports/txt?${exportQuery()}`}>
                {E.downloadTxt}
              </a>
            </>
          ) : (
            <p className="muted">{L.reporterRequired}</p>
          )}
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button type="button" className="btn grow" onClick={copyTxt} disabled={!model}>
            {L.copyText}
          </button>
          <button type="button" className="btn grow" onClick={sendWhatsapp} disabled={!model}>
            {L.whatsapp}
          </button>
        </div>
      </div>
    </>
  );
}
