'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLang } from './components/AppProviders';
import { api, ApiError, formatDay } from '@/lib/client';

interface HomeData {
  day: string;
  settings: { schoolNameKz: string; schoolNameRu: string; schoolYear: string };
  dutyName: string;
}

export default function HomePage() {
  const { L, lang } = useLang();
  const [data, setData] = useState<HomeData | null>(null);
  const [duty, setDuty] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<HomeData>('/api/home')
      .then((d) => {
        setData(d);
        setDuty(d.dutyName);
      })
      .catch((e: unknown) => {
        setError(e instanceof ApiError && e.code === 'not_configured' ? L.notConfigured : L.serverError);
      });
    // Загрузка только при открытии страницы.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveDuty() {
    if (!data) return;
    setStatus('saving');
    try {
      await api('/api/duty', { method: 'PUT', json: { day: data.day, name: duty } });
      setStatus('saved');
    } catch {
      setStatus('error');
    }
  }

  if (error) return <div className="error">{error}</div>;
  if (!data) return <p className="muted">{L.loading}</p>;

  const school = lang === 'kz' ? data.settings.schoolNameKz : data.settings.schoolNameRu;

  return (
    <>
      <h1>{school}</h1>
      <p className="muted">
        {L.journalTitle} · {formatDay(data.day)}
      </p>

      <div className="card">
        <div className="field">
          <label htmlFor="duty">{L.dutyName}</label>
          <input
            id="duty"
            type="text"
            value={duty}
            placeholder={L.dutyNamePlaceholder}
            onChange={(e) => {
              setDuty(e.target.value);
              setStatus('idle');
            }}
            onBlur={saveDuty}
          />
        </div>
        <div className="muted">
          {status === 'saving' && L.saving}
          {status === 'saved' && <span className="ok-text">{L.saved}</span>}
          {status === 'error' && <span className="error">{L.networkError}</span>}
        </div>
      </div>

      <div className="row">
        <Link className="btn btn-primary grow" href="/classes">
          {L.classes}
        </Link>
        <Link className="btn btn-soft grow" href="/reports">
          {L.reports}
        </Link>
      </div>
    </>
  );
}
