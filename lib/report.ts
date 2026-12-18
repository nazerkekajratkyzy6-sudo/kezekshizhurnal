// Чистая логика сводки: без базы и без сети, поэтому её можно проверять тестами.
import type { Reason } from './config';
import { t, type Lang } from './i18n';

export interface ScopeClass {
  id: number;
  name: string;
  teacher: string | null;
}
export interface AbsenceRow {
  day: string;
  classId: number;
  studentId: number;
  fullName: string;
  rosterNo: number;
  reason: Reason;
  note: string | null;
}
export interface ClassDayRow {
  classId: number;
  day: string;
  checked: boolean;
}
export interface DutyRow {
  day: string;
  name: string;
}
export interface DayCountRow {
  classId: number;
  total: number;
  home: number;
  homeNames: string[];
}
export interface ReportInput {
  from: string;
  to: string;
  classes: ScopeClass[];
  absences: AbsenceRow[];
  classDays: ClassDayRow[];
  duty: DutyRow[];
  dayCounts: DayCountRow[];
}

export interface ReportRow {
  day: string;
  classId: number;
  studentId: number;
  fullName: string;
  rosterNo: number;
  reason: Reason;
  note: string | null;
  checked: boolean;
}
export interface UncheckedItem {
  day: string;
  classId: number;
  className: string;
}
// Отсутствия одного ученика, сгруппированные в непрерывные периоды с одной причиной.
export interface StudentSpan {
  from: string;
  to: string;
  days: number;
  reason: Reason;
  notes: string[];
  unchecked: boolean;
}
export interface StudentSummary {
  studentId: number;
  fullName: string;
  rosterNo: number;
  totalDays: number;
  spans: StudentSpan[];
}
export interface ClassBlock {
  classId: number;
  className: string;
  teacher: string | null;
  checked: boolean | null; // только для сводки за один день
  total: number | null;
  home: number | null;
  present: number | null;
  homeNames: string[];
  rows: ReportRow[];
  students: StudentSummary[]; // по одной записи на ученика (для сводки за период)
}
export interface ReportModel {
  kind: 'day' | 'period';
  from: string;
  to: string;
  duty: DutyRow[];
  classesInScope: number;
  checkedClasses: number | null;
  unchecked: UncheckedItem[];
  incomplete: boolean;
  presentChecked: number | null;
  absentChecked: number;
  absentPreliminary: number;
  uniqueStudents: number;
  studentDays: number;
  byReason: Record<Reason, number>;
  blocks: ClassBlock[];
}

const key = (classId: number, day: string) => `${classId}|${day}`;

// Следующий учебный день: после пятницы — понедельник (суббота и воскресенье не считаются).
function nextSchoolDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + (d.getUTCDay() === 5 ? 3 : 1));
  return d.toISOString().slice(0, 10);
}

// Группирует отметки по ученику. Подряд идущие учебные дни с одной причиной сворачиваются в один период.
export function summarizeStudents(rows: ReportRow[]): StudentSummary[] {
  const byStudent = new Map<number, ReportRow[]>();
  for (const r of rows) {
    const list = byStudent.get(r.studentId) ?? [];
    list.push(r);
    byStudent.set(r.studentId, list);
  }
  const result: StudentSummary[] = [];
  for (const [studentId, list] of byStudent) {
    const sorted = [...list].sort((a, b) => a.day.localeCompare(b.day));
    const spans: StudentSpan[] = [];
    for (const r of sorted) {
      const last = spans[spans.length - 1];
      if (last && last.reason === r.reason && nextSchoolDay(last.to) === r.day) {
        last.to = r.day;
        last.days += 1;
        last.unchecked = last.unchecked || !r.checked;
        if (r.note && !last.notes.includes(r.note)) last.notes.push(r.note);
      } else {
        spans.push({ from: r.day, to: r.day, days: 1, reason: r.reason, notes: r.note ? [r.note] : [], unchecked: !r.checked });
      }
    }
    result.push({ studentId, fullName: sorted[0].fullName, rosterNo: sorted[0].rosterNo, totalDays: sorted.length, spans });
  }
  return result.sort((a, b) => a.rosterNo - b.rosterNo);
}

// Дата без года: «14.12». Период: «14.12–17.12» или одна дата, если он из одного дня.
export function spanDates(span: StudentSpan): string {
  const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
  return span.from === span.to ? short(span.from) : `${short(span.from)}–${short(span.to)}`;
}

// Строка для одного периода: «14.12–17.12 (Болеет) [*]».
export function spanText(span: StudentSpan, reasonLabel: string): string {
  const notes = span.notes.length ? `, ${span.notes.join(', ')}` : '';
  return `${spanDates(span)} (${reasonLabel}${notes})${span.unchecked ? ' [*]' : ''}`;
}

export function buildReport(input: ReportInput): ReportModel {
  const kind: 'day' | 'period' = input.from === input.to ? 'day' : 'period';
  const checkedKeys = new Set(input.classDays.filter((c) => c.checked).map((c) => key(c.classId, c.day)));

  // Дни, где что-то вносилось. Для сводки за один день это всегда сам день.
  const activeDays = new Set<string>();
  for (const c of input.classDays) activeDays.add(c.day);
  for (const a of input.absences) activeDays.add(a.day);
  if (kind === 'day') activeDays.add(input.from);

  const unchecked: UncheckedItem[] = [];
  for (const day of [...activeDays].sort()) {
    for (const c of input.classes) {
      if (!checkedKeys.has(key(c.id, day))) unchecked.push({ day, classId: c.id, className: c.name });
    }
  }

  const classOrder = new Map(input.classes.map((c, i) => [c.id, i]));
  const rows: ReportRow[] = input.absences
    .map((a) => ({
      day: a.day,
      classId: a.classId,
      studentId: a.studentId,
      fullName: a.fullName,
      rosterNo: a.rosterNo,
      reason: a.reason,
      note: a.note,
      checked: checkedKeys.has(key(a.classId, a.day)),
    }))
    .sort(
      (x, y) =>
        x.day.localeCompare(y.day) ||
        (classOrder.get(x.classId) ?? 0) - (classOrder.get(y.classId) ?? 0) ||
        x.rosterNo - y.rosterNo,
    );

  const checkedRows = rows.filter((r) => r.checked);
  const byReason: Record<Reason, number> = { illness: 0, event: 0, family: 0, unknown: 0, other: 0 };
  for (const r of checkedRows) byReason[r.reason] += 1;

  const counts = new Map(input.dayCounts.map((d) => [d.classId, d]));
  const blocks: ClassBlock[] = [];
  for (const c of input.classes) {
    const classRows = rows.filter((r) => r.classId === c.id);
    if (kind === 'period' && classRows.length === 0) continue;

    const isChecked = kind === 'day' ? checkedKeys.has(key(c.id, input.from)) : null;
    const dc = counts.get(c.id);
    const absentHere = classRows.filter((r) => r.checked).length;
    const present =
      kind === 'day' && isChecked && dc ? Math.max(0, dc.total - dc.home - absentHere) : null;

    blocks.push({
      classId: c.id,
      className: c.name,
      teacher: c.teacher,
      checked: isChecked,
      total: kind === 'day' && dc ? dc.total : null,
      home: kind === 'day' && dc ? dc.home : null,
      present,
      homeNames: kind === 'day' && dc ? dc.homeNames : [],
      rows: classRows,
      students: summarizeStudents(classRows),
    });
  }

  const presentChecked =
    kind === 'day' ? blocks.reduce((sum, b) => sum + (b.present ?? 0), 0) : null;

  return {
    kind,
    from: input.from,
    to: input.to,
    duty: input.duty,
    classesInScope: input.classes.length,
    checkedClasses: kind === 'day' ? input.classes.filter((c) => checkedKeys.has(key(c.id, input.from))).length : null,
    unchecked,
    incomplete: unchecked.length > 0,
    presentChecked,
    absentChecked: checkedRows.length,
    absentPreliminary: rows.length - checkedRows.length,
    uniqueStudents: new Set(checkedRows.map((r) => r.studentId)).size,
    studentDays: checkedRows.length,
    byReason,
    blocks,
  };
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

// Текстовая версия сводки (TXT, копирование). Ф.И.О. выводятся как есть, без перевода.
export function renderReportText(model: ReportModel, opts: { lang: Lang; schoolName: string; reporter: string }): string {
  const L = t(opts.lang);
  const lines: string[] = [];
  const period = model.kind === 'day' ? formatDate(model.from) : `${formatDate(model.from)} — ${formatDate(model.to)}`;

  lines.push(opts.schoolName);
  lines.push(`${L.journalTitle}: ${period}`);
  if (model.kind === 'day') {
    lines.push(`${L.dutyName}: ${model.duty[0]?.name || '—'}`);
  } else {
    for (const d of model.duty) lines.push(`${formatDate(d.day)} — ${L.dutyName}: ${d.name}`);
  }
  lines.push(`${L.reporter}: ${opts.reporter || '—'}`);
  lines.push(model.incomplete ? `${L.incomplete}` : `${L.complete}`);
  lines.push('');

  if (model.kind === 'day') {
    lines.push(`${L.checkedCountLabel}: ${model.checkedClasses} / ${model.classesInScope}`);
    lines.push(`${L.presentLabel}: ${model.presentChecked ?? 0}`);
    lines.push(`${L.absentLabel}: ${model.absentChecked}`);
    lines.push(`${L.prelimLabel}: ${model.absentPreliminary}`);
  } else {
    lines.push(L.reportPeriodNote);
    lines.push(`${L.uniqueStudents}: ${model.uniqueStudents}`);
    lines.push(`${L.studentDays}: ${model.studentDays}`);
    if (model.absentPreliminary) lines.push(`${L.prelimLabel}: ${model.absentPreliminary}`);
  }
  if (model.unchecked.length && model.kind === 'day') {
    lines.push(`${L.uncheckedClassesLabel}: ${model.unchecked.map((u) => u.className).join(', ')}`);
  }
  lines.push('');

  lines.push(`${L.byReason}:`);
  for (const reason of Object.keys(model.byReason) as Reason[]) {
    lines.push(`- ${L.reasons[reason]}: ${model.byReason[reason]}`);
  }
  lines.push('');

  if (model.absentChecked + model.absentPreliminary === 0 && model.kind === 'period') {
    lines.push(L.noData);
    return lines.join('\n');
  }

  lines.push(`${L.details}:`);
  if (model.kind === 'period') {
    for (const block of model.blocks) {
      if (block.students.length === 0) continue;
      lines.push('');
      lines.push(`${block.className} (${block.teacher ?? L.teacherUnknown})`);
      block.students.forEach((st, i) => {
        const spans = st.spans.map((sp) => spanText(sp, L.reasons[sp.reason])).join('; ');
        lines.push(`  ${i + 1}. ${st.fullName} — ${spans} · ${L.totalDaysLabel}: ${st.totalDays}`);
      });
    }
    if (model.absentPreliminary > 0) {
      lines.push('');
      lines.push(`[*] ${L.uncheckedWarning}`);
    }
    return lines.join('\n');
  }
  for (const block of model.blocks) {
    // В сводке за день непроверенные классы без отметок уже перечислены выше — не дублируем пустые блоки.
    if (model.kind === 'day' && !block.checked && block.rows.length === 0) continue;
    const status = model.kind === 'day' ? ` — ${block.checked ? L.checkedShort : L.uncheckedShort}` : '';
    lines.push('');
    lines.push(`${block.className} (${block.teacher ?? L.teacherUnknown})${status}`);
    if (model.kind === 'day' && block.checked && block.rows.length === 0) lines.push(`  ${L.allPresent}`);
    block.rows.forEach((r, i) => {
      const date = model.kind === 'period' ? `${formatDate(r.day)} ` : '';
      const pre = r.checked ? '' : ' [*]';
      const note = r.note ? ` (${r.note})` : '';
      lines.push(`  ${i + 1}. ${date}${r.fullName} — ${L.reasons[r.reason]}${note}${pre}`);
    });
    if (model.kind === 'day' && block.homeNames.length) {
      lines.push(`  ${L.homeSchoolingSection}: ${block.homeNames.join(', ')}`);
    }
  }
  if (model.absentPreliminary > 0) {
    lines.push('');
    lines.push(`[*] ${L.uncheckedWarning}`);
  }
  return lines.join('\n');
}
