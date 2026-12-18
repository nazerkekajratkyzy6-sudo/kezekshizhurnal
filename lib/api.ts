import 'server-only';
import { NotConfiguredError } from './db';
import { missingEnv } from './auth';
import { isMissingSchema, setupDatabase } from './setup';

export const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

export class BadRequest extends Error {}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...NO_STORE_HEADERS },
  });
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequest('body');
    return body as Record<string, unknown>;
  } catch {
    throw new BadRequest('body');
  }
}

export function toInt(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new BadRequest('id');
  return n;
}

// Запросы, меняющие данные, должны приходить с того же origin (защита от CSRF вместе с SameSite=Lax).
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(req.url).origin;
  } catch {
    return false;
  }
}

// Если таблиц ещё нет, создаём их и загружаем списки, затем повторяем запрос один раз.
async function runWithSetup(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    if (!isMissingSchema(error)) throw error;
    await setupDatabase();
    return await handler();
  }
}

// Общая обёртка: проверка настройки, origin, ошибок. Используется во всех маршрутах API.
export async function withOwner(
  req: Request,
  handler: () => Promise<Response>,
  options: { mutating: boolean },
): Promise<Response> {
  try {
    const missing = missingEnv();
    if (missing.length) return json({ error: 'not_configured', missing }, 503);
    if (options.mutating && !sameOrigin(req)) return json({ error: 'forbidden' }, 403);

    return await runWithSetup(handler);
  } catch (error) {
    if (error instanceof BadRequest) return json({ error: 'bad_request' }, 400);
    if (error instanceof NotConfiguredError) return json({ error: 'not_configured', missing: ['DATABASE_URL'] }, 503);
    console.error('api error', error instanceof Error ? error.name : 'unknown');
    return json({ error: 'server_error' }, 500);
  }
}

