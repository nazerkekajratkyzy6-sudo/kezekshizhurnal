// SQL миграций и служебные функции настройки. Скопировано из db/migrations и используется при первом запуске на сервере.
export const MIGRATIONS: { version: string; sql: string }[] = [
  { version: '0001_init.sql', sql: String.raw`-- 0001: начальная схема. Версионируется, применяется один раз (см. schema_migrations).

CREATE TABLE school_settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  school_name_kz text NOT NULL,
  school_name_ru text NOT NULL,
  school_year text NOT NULL DEFAULT '2026–2027',
  default_duty_name text NOT NULL DEFAULT 'Қайратқызы Назерке',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO school_settings (id, school_name_kz, school_name_ru)
VALUES (1, 'Ш. Уәлиханов атындағы орта мектебі КММ', 'КГУ «Средняя школа имени Ш. Уалиханова»');

CREATE TABLE classes (
  id serial PRIMARY KEY,
  import_key text NOT NULL UNIQUE,
  name text NOT NULL,
  grade_num integer NOT NULL,
  letter text NOT NULL,
  teacher_name text,                       -- NULL = не указан
  needs_review boolean NOT NULL DEFAULT true,
  source_photo text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE students (
  id serial PRIMARY KEY,
  class_id integer NOT NULL REFERENCES classes(id),
  roster_no integer NOT NULL,
  import_key text NOT NULL UNIQUE,         -- набор + класс + порядковый номер
  full_name text NOT NULL,
  home_schooling boolean NOT NULL DEFAULT false,
  needs_review boolean NOT NULL DEFAULT true,
  source_row integer,
  enrolled_on date NOT NULL DEFAULT DATE '2026-09-01',
  left_on date,                            -- NULL = в списке; история сохраняется
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_id, roster_no)
);
CREATE INDEX students_class_idx ON students (class_id);

CREATE TABLE duty_days (
  day date PRIMARY KEY,
  duty_name text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Проверка класса за дату. checked_at IS NULL = класс не проверен (или проверка снята).
CREATE TABLE class_checks (
  class_id integer NOT NULL REFERENCES classes(id),
  day date NOT NULL,
  checked_at timestamptz,
  PRIMARY KEY (class_id, day)
);

-- Одна запись на ученика за одну дату.
CREATE TABLE absences (
  student_id integer NOT NULL REFERENCES students(id),
  day date NOT NULL,
  reason text NOT NULL CHECK (reason IN ('illness', 'event', 'family', 'unknown', 'other')),
  note text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, day)
);
CREATE INDEX absences_day_idx ON absences (day);

-- Сессии хранятся только в виде HMAC от токена, сам токен в базе не лежит.
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE TABLE login_attempts (
  id bigserial PRIMARY KEY,
  key text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_attempts_at_idx ON login_attempts (at);
` },
];
