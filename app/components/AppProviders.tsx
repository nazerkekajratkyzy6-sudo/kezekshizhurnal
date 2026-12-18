'use client';

import Link from 'next/link';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { isLang, LANGS, t, type Dict, type Lang } from '@/lib/i18n';

interface LangValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  L: Dict;
}

const LangContext = createContext<LangValue | null>(null);

export function useLang(): LangValue {
  const value = useContext(LangContext);
  if (!value) throw new Error('AppProviders is missing');
  return value;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('kz');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('kz_lang');
      if (isLang(saved)) setLangState(saved);
    } catch {
      // Хранилище недоступно — остаётся казахский по умолчанию.
    }
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem('kz_lang', next);
    } catch {
      // Ignore: язык всё равно применён на текущем экране.
    }
  };

  const L = t(lang);
  return (
    <LangContext.Provider value={{ lang, setLang, L }}>
      <header className="topbar">
        <div>
          <strong>{L.journalTitle}</strong>
          <div className="subtitle">{L.journalSubtitle}</div>
        </div>
        <div className="seg" role="group" aria-label={L.lang}>
          {LANGS.map((code) => (
            <button key={code} type="button" className={code === lang ? 'seg-on' : ''} onClick={() => setLang(code)}>
              {code.toUpperCase()}
            </button>
          ))}
        </div>
      </header>
      <nav className="nav">
        <Link href="/">{L.home}</Link>
        <Link href="/classes">{L.classes}</Link>
        <Link href="/reports">{L.reports}</Link>
        <Link href="/settings">{L.settings}</Link>
      </nav>
      <main className="page">{children}</main>
    </LangContext.Provider>
  );
}
