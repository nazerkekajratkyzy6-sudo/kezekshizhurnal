'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLang } from '../components/AppProviders';
import { api, ApiError } from '@/lib/client';

interface Settings {
  schoolNameKz: string;
  schoolNameRu: string;
  schoolYear: string;
  defaultDutyName: string;
}

export default function SettingsPage() {
  const { L } = useLang();
  const [s, setS] = useState<Settings | null>(null);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Settings>('/api/settings')
      .then(setS)
      .catch((e: unknown) => setError(e instanceof ApiError && e.code === 'not_configured' ? L.notConfigured : L.serverError));
    // Загрузка при открытии страницы.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!s) return;
    setStatus('saving');
    try {
      const next = await api<Settings>('/api/settings', { method: 'PUT', json: s });
      setS(next);
      setStatus('saved');
    } catch {
      setStatus('error');
    }
  }

  if (error) return <div className="error">{error}</div>;
  if (!s) return <p className="muted">{L.loading}</p>;

  return (
    <>
      <h1>{L.settings}</h1>
      <form className="card" onSubmit={save}>
        <div className="field">
          <label htmlFor="kz">{L.schoolName}</label>
          <input id="kz" type="text" value={s.schoolNameKz} onChange={(e) => setS({ ...s, schoolNameKz: e.target.value })} required />
        </div>
        <div className="field">
          <label htmlFor="ru">{L.schoolNameRu}</label>
          <input id="ru" type="text" value={s.schoolNameRu} onChange={(e) => setS({ ...s, schoolNameRu: e.target.value })} required />
        </div>
        <div className="field">
          <label htmlFor="duty">{L.defaultDuty}</label>
          <input id="duty" type="text" value={s.defaultDutyName} onChange={(e) => setS({ ...s, defaultDutyName: e.target.value })} />
        </div>
        <button className="btn btn-primary btn-block" type="submit" disabled={status === 'saving'}>
          {L.saveSettings}
        </button>
        <div className="muted" style={{ marginTop: 8 }}>
          {status === 'saving' && L.saving}
          {status === 'saved' && <span className="ok-text">{L.saved}</span>}
          {status === 'error' && <span className="error">{L.unsavedWarning}</span>}
        </div>
      </form>
      <Link className="btn btn-block" href="/settings/roster">
        {L.rosterCheck}
      </Link>
    </>
  );
}
