// npm run db:setup — последовательно: безопасные миграции, затем однократное заполнение списками.
import { createPool } from './_pool';
import { runMigrations } from './migrate';
import { seed } from './seed';

const pool = createPool();
try {
  const ran = await runMigrations(pool);
  console.log(ran.length ? `Миграции: ${ran.join(', ')}` : 'Миграции: новых нет.');
  const result = await seed(pool);
  console.log(
    `Списки: в базе ${result.classes} классов и ${result.students} учеников (добавлено новых: ${result.insertedStudents}).`,
  );
  console.log('Готово. Можно открывать приложение.');
} finally {
  await pool.end();
}
