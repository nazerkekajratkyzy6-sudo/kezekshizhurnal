import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spanText, summarizeStudents, type ReportRow } from '../lib/report';

const row = (day: string, reason: ReportRow['reason'], checked = true, note: string | null = null): ReportRow => ({
  day,
  classId: 1,
  studentId: 7,
  fullName: 'Сагидолда Адлет',
  rosterNo: 3,
  reason,
  note,
  checked,
});

test('подряд идущие дни с одной причиной сворачиваются в один период', () => {
  const [st] = summarizeStudents([
    row('2026-12-14', 'illness'),
    row('2026-12-15', 'illness'),
    row('2026-12-16', 'illness'),
    row('2026-12-17', 'illness'),
  ]);
  assert.equal(st.totalDays, 4);
  assert.equal(st.spans.length, 1);
  assert.equal(spanText(st.spans[0], 'Болеет'), '14.12–17.12 (Болеет)');
});

test('пятница и понедельник считаются подряд, если между ними выходные', () => {
  const [st] = summarizeStudents([row('2026-12-18', 'family'), row('2026-12-21', 'family')]);
  assert.equal(st.spans.length, 1);
  assert.equal(st.spans[0].days, 2);
});

test('смена причины или пропуск дня создают новый период', () => {
  const [st] = summarizeStudents([
    row('2026-12-14', 'illness'),
    row('2026-12-15', 'family'),
    row('2026-12-17', 'family'),
  ]);
  assert.equal(st.spans.length, 3);
  assert.equal(st.totalDays, 3);
});

test('непроверенные отметки помечаются и не теряются', () => {
  const [st] = summarizeStudents([row('2026-12-14', 'illness', false)]);
  assert.equal(st.spans[0].unchecked, true);
  assert.equal(spanText(st.spans[0], 'Болеет'), '14.12 (Болеет) [*]');
});
