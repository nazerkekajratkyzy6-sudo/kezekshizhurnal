import 'server-only';
import { NotConfiguredError } from './db';
import { isSessionValid, missingEnv, readCookie, SESSION_COOKIE, sessionSecret } from './auth';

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

// Общая обёртка: проверка настройки, origin, сессии, ошибок. Используется во всех маршрутах API.
export async function withOwner(
  req: Request,
  handler: () => Promise<Response>,
  options: { mutating: boolean },
): Promise<Response> {
  try {
    const missing = missingEnv();
    if (missing.length) return json({ error: 'not_configured', missing }, 503);
    if (options.mutating && !sameOrigin(req)) return json({ error: 'forbidden' }, 403);

    const token = readCookie(req, SESSION_COOKIE);
    const secret = sessionSecret();
    if (!token || !(await isSessionValid(token, secret))) return json({ error: 'unauthorized' }, 401);

    return await handler();
  } catch (error) {
    if (error instanceof BadRequest) return json({ error: 'bad_request' }, 400);
    if (error instanceof NotConfiguredError) return json({ error: 'not_configured', missing: ['DATABASE_URL'] }, 503);
    console.error('api error', error instanceof Error ? error.name : 'unknown');
    return json({ error: 'server_error' }, 500);
  }
}

// Для маршрутов без входа (вход): только общие сообщения, без деталей ошибок.
export async function withPublicErrors(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof BadRequest) return json({ error: "bad_request" }, 400);
    if (error instanceof NotConfiguredError) return json({ error: "not_configured", missing: ["DATABASE_URL"] }, 503);
    console.error("public api error", error instanceof Error ? error.name : "unknown");
    return json({ error: "server_error" }, 500);
  }
}
