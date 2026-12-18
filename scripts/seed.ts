// npm run db:seed — однократное заполнение списками. Повтор безопасен: существующие записи
// (включая исправленные имена, названия классов и отметки) не перезаписываются.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Pool } from '@neondatabase/serverless';
import { parseClassName } from '../lib/classname';
import { createPool } from './_pool';

const SEED_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'seed-data', 'rosters.json');
const EXPECTED_CLASSES = 35;
const EXPECTED_STUDENTS = 443;

interface RosterFile {
  dataset_id: string;
  classes: {
    class_name: string;
    class_teacher: string | null;
    source_photo: string | null;
    students: { source_row: number; full_name: string; home_schooling: boolean }[];
  }[];
}

export async function seed(pool: Pool): Promise<{ classes: number; students: number; insertedStudents: number }> {
  const data = JSON.parse(await readFile(SEED_FILE, 'utf8')) as RosterFile;
  const studentTotal = data.classes.reduce((sum, c) => sum + c.students.length, 0);
  if (data.classes.length !== EXPECTED_CLASSES || studentTotal !== EXPECTED_STUDENTS) {
    throw new Error(`Набор не совпадает с ожидаемым: ${data.classes.length} классов, ${studentTotal} учеников.`);
  }

  const client = await pool.connect();
  let insertedStudents = 0;
  try {
    await client.query('BEGIN');
    for (const cls of data.classes) {
      const { gradeNum, letter } = parseClassName(cls.class_name);
      const classKey = `${data.dataset_id}|${cls.class_name}`;
      const teacher = cls.class_teacher?.trim() ? cls.class_teacher.trim() : null;

      await client.query(
        `INSERT INTO classes (import_key, name, grade_num, letter, teacher_name, source_photo)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (import_key) DO NOTHING`,
        [classKey, cls.class_name, gradeNum, letter, teacher, cls.source_photo],
      );
      const classRow = await client.query<{ id: number }>('SELECT id FROM classes WHERE import_key = $1', [classKey]);
      const classId = classRow.rows[0]?.id;
      if (classId === undefined) throw new Error(`Не удалось найти класс ${cls.class_name}`);

      for (const [index, student] of cls.students.entries()) {
        const rosterNo = index + 1;
        const studentKey = `${classKey}|${rosterNo}`;
        const result = await client.query(
          `INSERT INTO students (class_id, roster_no, import_key, full_name, home_schooling, source_row)
           VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (import_key) DO NOTHING`,
          [classId, rosterNo, studentKey, student.full_name, student.home_schooling, student.source_row],
        );
        insertedStudents += result.rowCount ?? 0;
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  const counts = await pool.query<{ classes: number; students: number }>(
    `SELECT (SELECT count(*)::int FROM classes) AS classes, (SELECT count(*)::int FROM students) AS students`,
  );
  return { classes: counts.rows[0]?.classes ?? 0, students: counts.rows[0]?.students ?? 0, insertedStudents };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const pool = createPool();
  try {
    const result = await seed(pool);
    console.log(
      `Списки загружены: в базе ${result.classes} классов и ${result.students} учеников (добавлено новых: ${result.insertedStudents}).`,
    );
  } finally {
    await pool.end();
  }
}
