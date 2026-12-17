'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useLang } from '../components/AppProviders';
import { api, ApiError, formatDay, shiftDay } from '@/lib/client';
import { t } from '@/lib/i18n';

interface ClassRow {
  id: number;
  name: string;
  teacherName: string | null;
  needsReview: boolean;
  total: number;
  home: number;
  absent: number;
  checkedAt: string | null;
}

function ClassesInner() {
  const { L, lang } = useLang();
  const router = useRouter();
  const params = useSearchParams();
  const [day, setDay] = useState<string | null>(params.get('day'));
  const [classes, setClasses] = useState<ClassRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const qs = day ? `?day=${day}` : '';
    api<{ day: string; classes: ClassRow[] }>(`/api/classes${qs}`)
      .then((res) => {
        setClasses(res.classes);
        if (!day) setDay(res.day);
      })
      .catch((e: unknown) => setError(e instanceof ApiError && e.code === 'not_configured' ? L.notConfigured : L.serverError));
    // Перезагрузка при смене даты.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  function go(next: string) {
    setClasses(null);
    setDay(next);
    router.replace(`/classes?day=${next}`);
  }

  const checkedCount = classes?.filter((c) => c.checkedAt).length ?? 0;

  return (
    <>
      <h1>{L.classesList}</h1>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <button className="btn" type="button" onClick={() => day && go(shiftDay(day, -1))} aria-label={L.prevDay}>
          ‹
        </button>
        <input
          type="date"
          className="grow"
          style={{ minWidth: 0 }}
          aria-label={L.date}
          value={day ?? ''}
          onChange={(e) => e.target.value && go(e.target.value)}
        />
        <button className="btn" type="button" onClick={() => day && go(shiftDay(day, 1))} aria-label={L.nextDay}>
          ›
        </button>
      </div>
      <p className="muted">
        {day ? formatDay(day) : ''} · {L.classesLoaded}: {classes?.length ?? '…'} · {L.checkedShort}: {checkedCount}
      </p>
      {error && <div className="error">{error}</div>}
      {!classes && !error && <p className="muted">{L.loading}</p>}
      {classes?.map((c) => (
        <Link key={c.id} className="classcard" href={`/classes/${c.id}?day=${day}`}>
          <div className="row">
            <span className="title">{c.name}</span>
            {c.checkedAt ? (
              <span className="badge badge-ok">{L.checkedShort}</span>
            ) : (
              <span className="badge badge-warn">{L.uncheckedShort}</span>
            )}
            {c.needsReview && <span className="badge">{L.reviewTag}</span>}
          </div>
          <div className="muted">
            {L.teacher}: {c.teacherName ?? t(lang).teacherUnknown}
          </div>
          <div className="muted">
            {L.expectedInBuilding}: {c.total - c.home} · {L.absentCount}: {c.absent}
            {c.home > 0 && ` · ${L.homeSchoolingTag}: ${c.home}`}
          </div>
        </Link>
      ))}
    </>
  );
}

export default function ClassesPage() {
  return (
    <Suspense fallback={<p className="muted">…</p>}>
      <ClassesInner />
    </Suspense>
  );
}
