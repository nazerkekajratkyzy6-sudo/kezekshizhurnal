import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, renderReportText, type ReportInput } from '../lib/report';
import { buildWhatsappClassText } from '../lib/whatsapp';
import { dateRange, isIsoDate, addDays } from '../lib/config';
import { parseClassName } from '../lib/classname';

const classes = [
  { id: 1, name: '1А', teacher: 'Т. Т.' },
  { id: 2, name: '2А', teacher: null },
];

function base(overrides: Partial<ReportInput>): ReportInput {
  return {
    from: '2026-12-15',
    to: '2026-12-15',
    classes,
    absences: [],
    classDays: [],
    duty: [],
    dayCounts: [],
    ...overrides,
  };
}

test('сводка за день: непроверенный класс даёт предварительные отметки', () => {
  const model = buildReport(
    base({
      absences: [
        { day: '2026-12-15', classId: 1, studentId: 10, fullName: 'Иванов И.', rosterNo: 1, reason: 'illness', note: null },
        { day: '2026-12-15', classId: 2, studentId: 20, fullName: 'Петрова А.', rosterNo: 3, reason: 'unknown', note: null },
      ],
      classDays: [{ classId: 1, day: '2026-12-15', checked: true }],
      dayCounts: [
        { classId: 1, total: 5, home: 1, homeNames: ['Домашний А.'] },
        { classId: 2, total: 4, home: 0, homeNames: [] },
      ],
    }),
  );
  assert.equal(model.kind, 'day');
  assert.equal(model.checkedClasses, 1);
  assert.equal(model.incomplete, true);
  assert.equal(model.absentChecked, 1);
  assert.equal(model.absentPreliminary, 1);
  // 5 учеников - 1 на дому - 1 отсутствующий = 3 присутствующих в проверенном классе
  assert.equal(model.presentChecked, 3);
  assert.deepEqual(model.unchecked.map((u) => u.className), ['2А']);
});

test('сводка за период: один ученик три дня — один уникальный и три ученико-дня', () => {
  const absences = ['2026-12-08', '2026-12-09', '2026-12-10'].map((day) => ({
    day,
    classId: 1,
    studentId: 10,
    fullName: 'Иванов И.',
    rosterNo: 1,
    reason: 'illness' as const,
    note: null,
  }));
  const classDays = ['2026-12-08', '2026-12-09', '2026-12-10'].flatMap((day) => [
    { classId: 1, day, checked: true },
    { classId: 2, day, checked: true },
  ]);
  const model = buildReport(base({ from: '2026-12-08', to: '2026-12-10', absences, classDays }));
  assert.equal(model.kind, 'period');
  assert.equal(model.uniqueStudents, 1);
  assert.equal(model.studentDays, 3);
  assert.equal(model.incomplete, false);
  assert.equal(model.byReason.illness, 3);
});

test('пустой период даёт нулевые итоги и сообщение «нет отметок»', () => {
  const model = buildReport(base({ from: '2026-12-01', to: '2026-12-02' }));
  assert.equal(model.studentDays, 0);
  const text = renderReportText(model, { lang: 'ru', schoolName: 'Школа', reporter: 'Иванова' });
  assert.ok(text.includes('За выбранный период нет сохранённых отметок'));
});

test('текст сохраняет казахские буквы и ФИО без перевода', () => {
  const model = buildReport(
    base({
      absences: [
        { day: '2026-12-15', classId: 1, studentId: 1, fullName: 'Әзімхан Қайсар Қанатұлы', rosterNo: 1, reason: 'other', note: 'Ескерту' },
      ],
      classDays: [{ classId: 1, day: '2026-12-15', checked: true }],
      dayCounts: [{ classId: 1, total: 3, home: 0, homeNames: [] }],
    }),
  );
  const text = renderReportText(model, { lang: 'kz', schoolName: 'Ш. Уәлиханов атындағы орта мектебі КММ', reporter: 'Қайратқызы Назерке' });
  assert.ok(text.includes('Әзімхан Қайсар Қанатұлы'));
  assert.ok(text.includes('Қайратқызы Назерке'));
});

test('WhatsApp-текст: без получателя, с пометкой о предварительных данных', () => {
  const text = buildWhatsappClassText({
    lang: 'ru',
    day: '2026-12-15',
    className: '9А',
    dutyName: 'Қайратқызы Назерке',
    checked: false,
    absentees: [{ fullName: 'Ахметов А.', reason: 'unknown', note: null }],
  });
  assert.ok(text.includes('15.12.2026, 9А класс.'));
  assert.ok(text.includes('ещё не проверен'));
  assert.ok(text.includes('уточните причины отсутствия: Ахметов А.'));
});

test('вспомогательные функции дат и классов', () => {
  assert.equal(isIsoDate('2026-02-30'), false);
  assert.equal(isIsoDate('2026-12-15'), true);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.deepEqual(dateRange('2026-12-14', '2026-12-16').length, 3);
  assert.deepEqual(parseClassName('10Ә'), { gradeNum: 10, letter: 'Ә' });
});
