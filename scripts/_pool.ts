// Общий способ подключения для скриптов миграций и seed (WebSocket-пул Neon).
import ws from 'ws';
import { Pool, neonConfig } from '@neondatabase/serverless';

neonConfig.webSocketConstructor = ws;

// Для миграций предпочтительна прямая строка (DATABASE_URL_UNPOOLED, которую ставит интеграция Neon в Vercel).
export function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) {
    throw new Error('Строка подключения не задана. Добавьте DATABASE_URL_UNPOOLED или DATABASE_URL в .env (см. README_RU.md).');
  }
  return url;
}

export function createPool(): Pool {
  return new Pool({ connectionString: requireDatabaseUrl() });
}
