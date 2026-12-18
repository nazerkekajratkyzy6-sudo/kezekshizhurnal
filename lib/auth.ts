import 'server-only';

// Вход по паролю убран: сайт открыт по ссылке. Нужна только строка базы данных.
export const REQUIRED_ENV = ['DATABASE_URL'] as const;

export function missingEnv(): string[] {
  return REQUIRED_ENV.filter((name) => !process.env[name]);
}
