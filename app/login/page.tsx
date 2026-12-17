'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useLang } from '../components/AppProviders';
import { api, ApiError } from '@/lib/client';

export default function LoginPage() {
  const { L } = useLang();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/api/auth/login', { method: 'POST', json: { password } });
      router.replace('/');
    } catch (err) {
      const code = err instanceof ApiError ? err.code : '';
      if (code === 'too_many_attempts') setError(L.tooManyAttempts);
      else if (code === 'not_configured') setError(L.notConfigured);
      else if (code === 'network') setError(L.networkError);
      else setError(L.wrongPassword);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>{L.login}</h1>
      <form onSubmit={submit} className="card">
        <div className="field">
          <label htmlFor="password">{L.passwordLabel}</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        {error && <div className="error">{error}</div>}
        <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
          {busy ? L.signingIn : L.signIn}
        </button>
      </form>
    </>
  );
}
