import 'server-only';
import { query } from './db';
import type { Reason } from './config';
import type { AbsenceRow, ClassDayRow, DayCountRow, DutyRow, ReportInput, ScopeClass } from './report';
import { parseClassName } from './classname';

// Порядок букв классов по казахскому алфавиту: А, Ә, Б, В…
const KZ_ALPHABET = 'АӘБВГҒДЕЁЖЗИЙКҚЛМНҢОӨПРСТУҰҮФХҺЦЧШЩЪЫІЬЭЮЯ';
function classOrder(alias: string): string {
  const p = alias ? `${alias}.` : '';
  return `${p}grade_num, NULLIF(strpos('${KZ_ALPHABET}', ${p}letter), 0) NULLS LAST, ${p}letter`;
}

export interface Settings {
  schoolNameKz: string;
  schoolNameRu: string;
  schoolYear: string;
  defaultDutyName: string;
}

export async function getSettings(): Promise<Settings> {
  const rows = await query<{ kz: string; ru: string; year: string; duty: string }>(
    'SELECT school_name_kz AS kz, school_name_ru AS ru, school_year AS year, default_duty_name AS duty FROM school_settings WHERE id = 1',
  );
  const r = rows[0];
  return {
    schoolNameKz: r?.kz ?? '',
    schoolNameRu: r?.ru ?? '',
    schoolYear: r?.year ?? '',
    defaultDutyName: r?.duty ?? '',
  };
}

export async function updateSettings(input: { schoolNameKz?: string; schoolNameRu?: string; defaultDutyName?: string }) {
  await query(
    `UPDATE school_settings SET
       school_name_kz = COALESCE($1::text, school_name_kz),
       school_name_ru = COALESCE($2::text, school_name_ru),
       default_duty_name = COALESCE($3::text, default_duty_name),
       updated_at = now()
     WHERE id = 1`,
    [input.schoolNameKz ?? null, input.schoolNameRu ?? null, input.defaultDutyName ?? null],
  );
}

export async function getDutyName(day: string): Promise<string> {
  const rows = await query<{ name: string }>('SELECT duty_name AS name FROM duty_days WHERE day = $1::date', [day]);
  if (rows[0]) return rows[0].name;
  return (await getSettings()).defaultDutyName;
}

export async function setDutyName(day: string, name: string): Promise<void> {
  await query(
    `INSERT INTO duty_days (day, duty_name) VALUES ($1::date, $2)
     ON CONFLICT (day) DO UPDATE SET duty_name = EXCLUDED.duty_name, updated_at = now()`,
    [day, name],
  );
}

export interface ClassSummary {
  id: number;
  name: string;
  teacherName: string | null;
  needsReview: boolean;
  total: number;
  home: number;
  absent: number;
  checkedAt: string | null;
}

export async function listClasses(day: string): Promise<ClassSummary[]> {
  return query<ClassSummary>(
    `SELECT c.id, c.name, c.teacher_name AS "teacherName", c.needs_review AS "needsReview",
       (SELECT count(*)::int FROM students s WHERE s.class_id = c.id
          AND s.enrolled_on <= $1::date AND (s.left_on IS NULL OR s.left_on > $1::date)) AS total,
       (SELECT count(*)::int FROM students s WHERE s.class_id = c.id AND s.home_schooling
          AND s.enrolled_on <= $1::date AND (s.left_on IS NULL OR s.left_on > $1::date)) AS home,
       (SELECT count(*)::int FROM absences a JOIN students s ON s.id = a.student_id
          WHERE s.class_id = c.id AND a.day = $1::date) AS absent,
       cc.checked_at AS "checkedAt"
     FROM classes c
     LEFT JOIN class_checks cc ON cc.class_id = c.id AND cc.day = $1::date
     ORDER BY ${classOrder('c')}`,
    [day],
  );
}

export interface ClassDetail {
  id: number;
  name: string;
  teacherName: string | null;
  checkedAt: string | null;
  students: {
    id: number;
    rollNo: number;
    fullName: string;
    homeSchooling: boolean;
    needsReview: boolean;
    absence: { reason: Reason; note: string | null } | null;
  }[];
}

export async function getClassDetail(classId: number, day: string): Promise<ClassDetail | null> {
  const classRows = await query<{ id: number; name: string; teacherName: string | null; checkedAt: string | null }>(
    `SELECT c.id, c.name, c.teacher_name AS "teacherName", cc.checked_at AS "checkedAt"
       FROM classes c LEFT JOIN class_checks cc ON cc.class_id = c.id AND cc.day = $2::date
      WHERE c.id = $1`,
    [classId, day],
  );
  const cls = classRows[0];
  if (!cls) return null;

  const students = await query<{
    id: number;
    rollNo: number;
    fullName: string;
    homeSchooling: boolean;
    needsReview: boolean;
    reason: Reason | null;
    note: string | null;
  }>(
    `SELECT s.id, s.roster_no AS "rollNo", s.full_name AS "fullName", s.home_schooling AS "homeSchooling",
            s.needs_review AS "needsReview", a.reason, a.note
       FROM students s
       LEFT JOIN absences a ON a.student_id = s.id AND a.day = $2::date
      WHERE s.class_id = $1 AND s.enrolled_on <= $2::date AND (s.left_on IS NULL OR s.left_on > $2::date)
      ORDER BY s.roster_no`,
    [classId, day],
  );

  return {
    id: cls.id,
    name: cls.name,
    teacherName: cls.teacherName,
    checkedAt: cls.checkedAt,
    students: students.map((s) => ({
      id: s.id,
      rollNo: s.rollNo,
      fullName: s.fullName,
      homeSchooling: s.homeSchooling,
      needsReview: s.needsReview,
      absence: s.reason ? { reason: s.reason, note: s.note } : null,
    })),
  };
}

// Отметка отсутствия: одна запись на ученика за дату. Повтор безопасен (ON CONFLICT).
export async function upsertAbsence(studentId: number, day: string, reason: Reason, note: string | null): Promise<boolean> {
  const rows = await query<{ id: number }>(
    `INSERT INTO absences (student_id, day, reason, note)
     SELECT s.id, $2::date, $3::text, $4::text FROM students s
      WHERE s.id = $1 AND NOT s.home_schooling
        AND s.enrolled_on <= $2::date AND (s.left_on IS NULL OR s.left_on > $2::date)
     ON CONFLICT (student_id, day) DO UPDATE
       SET reason = EXCLUDED.reason, note = EXCLUDED.note, updated_at = now()
     RETURNING student_id AS id`,
    [studentId, day, reason, note],
  );
  return rows.length > 0;
}

export async function deleteAbsence(studentId: number, day: string): Promise<void> {
  await query('DELETE FROM absences WHERE student_id = $1 AND day = $2::date', [studentId, day]);
}

export async function setClassChecked(classId: number, day: string, checked: boolean): Promise<void> {
  await query(
    `INSERT INTO class_checks (class_id, day, checked_at)
     VALUES ($1, $2::date, CASE WHEN $3::boolean THEN now() ELSE NULL END)
     ON CONFLICT (class_id, day) DO UPDATE SET checked_at = EXCLUDED.checked_at`,
    [classId, day, checked],
  );
}

// ----- Список классов для проверки -----
export interface RosterClass {
  id: number;
  name: string;
  teacherName: string | null;
  needsReview: boolean;
  students: { id: number; rollNo: number; fullName: string; homeSchooling: boolean; needsReview: boolean }[];
}

export async function getRoster(): Promise<RosterClass[]> {
  const classes = await query<{ id: number; name: string; teacherName: string | null; needsReview: boolean }>(
    `SELECT id, name, teacher_name AS "teacherName", needs_review AS "needsReview"
       FROM classes ORDER BY ${classOrder('')}`,
  );
  const students = await query<{
    id: number;
    classId: number;
    rollNo: number;
    fullName: string;
    homeSchooling: boolean;
    needsReview: boolean;
  }>(
    `SELECT id, class_id AS "classId", roster_no AS "rollNo", full_name AS "fullName",
            home_schooling AS "homeSchooling", needs_review AS "needsReview"
       FROM students WHERE left_on IS NULL ORDER BY class_id, roster_no`,
  );
  return classes.map((c) => ({
    ...c,
    students: students
      .filter((s) => s.classId === c.id)
      .map(({ classId: _c, ...s }) => s),
  }));
}

export async function updateStudent(
  id: number,
  patch: { fullName?: string; needsReview?: boolean; homeSchooling?: boolean },
): Promise<boolean> {
  const rows = await query<{ id: number }>(
    `UPDATE students SET
       full_name = COALESCE($2::text, full_name),
       needs_review = COALESCE($3::boolean, needs_review),
       home_schooling = COALESCE($4::boolean, home_schooling),
       updated_at = now()
     WHERE id = $1 RETURNING id`,
    [id, patch.fullName ?? null, patch.needsReview ?? null, patch.homeSchooling ?? null],
  );
  return rows.length > 0;
}

// Добавляет ученика в конец списка класса. Номер по порядку ставится автоматически.
export async function addStudent(classId: number, fullName: string): Promise<number | null> {
  const rows = await query<{ id: number }>(
    `INSERT INTO students (class_id, roster_no, import_key, full_name)
     SELECT c.id,
            COALESCE((SELECT max(s.roster_no) FROM students s WHERE s.class_id = c.id), 0) + 1,
            'manual|' || c.id || '|' || (extract(epoch FROM clock_timestamp()) * 1000)::bigint || '|' || floor(random() * 1000000)::int,
            $2::text
       FROM classes c WHERE c.id = $1
     RETURNING id`,
    [classId, fullName],
  );
  return rows[0]?.id ?? null;
}

export async function updateClass(
  id: number,
  patch: { name?: string; teacherName?: string | null; setTeacher?: boolean; needsReview?: boolean },
): Promise<boolean> {
  let grade: number | null = null;
  let letter: string | null = null;
  if (patch.name) {
    const parsed = parseClassName(patch.name);
    grade = parsed.gradeNum;
    letter = parsed.letter;
  }
  const rows = await query<{ id: number }>(
    `UPDATE classes SET
       name = COALESCE($2::text, name),
       grade_num = COALESCE($3::int, grade_num),
       letter = COALESCE($4::text, letter),
       teacher_name = CASE WHEN $5::boolean THEN $6::text ELSE teacher_name END,
       needs_review = COALESCE($7::boolean, needs_review),
       updated_at = now()
     WHERE id = $1 RETURNING id`,
    [id, patch.name ?? null, grade, letter, patch.setTeacher ?? false, patch.teacherName ?? null, patch.needsReview ?? null],
  );
  return rows.length > 0;
}

// ----- Данные для сводки -----
export async function loadReportInput(from: string, to: string, classId: number | null): Promise<ReportInput> {
  const classes = await query<{ id: number; name: string; teacher: string | null }>(
    `SELECT id, name, teacher_name AS teacher FROM classes
      WHERE ($1::int IS NULL OR id = $1::int) ORDER BY ${classOrder('')}`,
    [classId],
  );
  const absences = await query<AbsenceRow>(
    `SELECT a.day::text AS day, s.class_id AS "classId", s.id AS "studentId", s.full_name AS "fullName",
            s.roster_no AS "rosterNo", a.reason, a.note
       FROM absences a JOIN students s ON s.id = a.student_id
      WHERE a.day BETWEEN $1::date AND $2::date AND ($3::int IS NULL OR s.class_id = $3::int)
      ORDER BY a.day, s.roster_no`,
    [from, to, classId],
  );
  const classDays = await query<ClassDayRow>(
    `SELECT class_id AS "classId", day::text AS day, (checked_at IS NOT NULL) AS checked
       FROM class_checks
      WHERE day BETWEEN $1::date AND $2::date AND ($3::int IS NULL OR class_id = $3::int)`,
    [from, to, classId],
  );
  const duty = await query<DutyRow>(
    'SELECT day::text AS day, duty_name AS name FROM duty_days WHERE day BETWEEN $1::date AND $2::date ORDER BY day',
    [from, to],
  );
  const dayCounts: DayCountRow[] =
    from === to
      ? await query<DayCountRow>(
          `SELECT s.class_id AS "classId", count(*)::int AS total,
                  count(*) FILTER (WHERE s.home_schooling)::int AS home,
                  COALESCE(array_agg(s.full_name ORDER BY s.roster_no) FILTER (WHERE s.home_schooling), '{}') AS "homeNames"
             FROM students s
            WHERE s.enrolled_on <= $1::date AND (s.left_on IS NULL OR s.left_on > $1::date)
              AND ($2::int IS NULL OR s.class_id = $2::int)
            GROUP BY s.class_id`,
          [from, classId],
        )
      : [];

  const scope: ScopeClass[] = classes.map((c) => ({ id: c.id, name: c.name, teacher: c.teacher }));
  return { from, to, classes: scope, absences, classDays, duty, dayCounts };
}
