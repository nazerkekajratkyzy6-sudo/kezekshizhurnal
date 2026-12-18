import 'server-only';
import { Pool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';
import rosters from '../db/seed-data/rosters.json';
import { parseClassName } from './classname';
import { NotConfiguredError } from './db';
import { MIGRATIONS } from './setup-sql';

neonConfig.webSocketConstructor = ws;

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

// Ошибка «таблицы нет» означает, что база ещё не создана.
export function isMissingSchema(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  const message = error instanceof Error ? error.message : '';
  return code === '42P01' || /relation .* does not exist/i.test(message);
}

// Создаёт таблицы и загружает списки. Повторный запуск безопасен: уже применённые миграции
// пропускаются, а существующие ученики и классы не перезаписываются.
export async function setupDatabase(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new NotConfiguredError('DATABASE_URL');
  const pool = new Pool({ connectionString: url });
  try {
    await pool.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const appliedRows = await pool.query<{ version: string }>('SELECT version FROM schema_migrations');
    const applied = new Set(appliedRows.rows.map((row) => row.version));

    for (const migration of MIGRATIONS) {
      if (applied.has(migration.version)) continue;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(migration.sql);
        await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [migration.version]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }

    await seedRosters(pool);
  } finally {
    await pool.end();
  }
}

async function seedRosters(pool: Pool): Promise<void> {
  const data = rosters as unknown as RosterFile;
  const studentTotal = data.classes.reduce((sum, c) => sum + c.students.length, 0);
  if (data.classes.length !== EXPECTED_CLASSES || studentTotal !== EXPECTED_STUDENTS) {
    throw new Error(`Набор не совпадает с ожидаемым: ${data.classes.length} классов, ${studentTotal} учеников.`);
  }

  const client = await pool.connect();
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
        await client.query(
          `INSERT INTO students (class_id, roster_no, import_key, full_name, home_schooling, source_row)
           VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (import_key) DO NOTHING`,
          [classId, rosterNo, studentKey, student.full_name, student.home_schooling, student.source_row],
        );
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
