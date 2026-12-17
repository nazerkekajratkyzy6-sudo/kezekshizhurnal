import 'server-only';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { NotConfiguredError, query } from './db';

export const SESSION_COOKIE = 'kz_session';
const SESSION_DAYS = 30;
export const LOGIN_WINDOW_MINUTES = 15;
export const LOGIN_MAX_PER_CLIENT = 5;
export const LOGIN_MAX_TOTAL = 30;

export const REQUIRED_ENV = ['DATABASE_URL', 'APP_PASSWORD'] as const;
export const MIN_PASSWORD_LENGTH = 8;

export function missingEnv(): string[] {
  const missing: string[] = REQUIRED_ENV.filter((name) => !process.env[name]);
  const pw = process.env.APP_PASSWORD ?? '';
  if (pw && pw.length < MIN_PASSWORD_LENGTH) missing.push('APP_PASSWORD (короче 8 символов)');
  return missing;
}

// Пароль одновременно подписывает сессии: смена APP_PASSWORD выводит из системы все телефоны.
export function sessionSecret(): string {
  return `kezekshi:${process.env.APP_PASSWORD ?? ''}`;
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

function sealToken(token: string, secret: string): string {
  return createHmac('sha256', secret).update(token).digest('base64url');
}

export function readCookie(req: Request, name: string): string | undefined {
  const raw = req.headers.get('cookie') ?? '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0 && part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return undefined;
}

export async function isSessionValid(token: string, secret: string): Promise<boolean> {
  const rows = await query<{ ok: number }>(
    'SELECT 1 AS ok FROM sessions WHERE token_hash = $1 AND expires_at > now()',
    [sealToken(token, secret)],
  );
  return rows.length > 0;
}

export async function createSession(secret: string): Promise<string> {
  await query('DELETE FROM sessions WHERE expires_at < now()');
  const token = randomBytes(32).toString('base64url');
  await query('INSERT INTO sessions (token_hash, expires_at) VALUES ($1, now() + make_interval(days => $2))', [
    sealToken(token, secret),
    SESSION_DAYS,
  ]);
  return token;
}

export async function deleteSession(token: string, secret: string): Promise<void> {
  await query('DELETE FROM sessions WHERE token_hash = $1', [sealToken(token, secret)]);
}

export function sessionCookie(token: string): string {
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

export function clientKey(req: Request): string {
  const forwarded = (req.headers.get('x-forwarded-for') ?? '').split(',')[0]?.trim();
  const ip = forwarded || req.headers.get('x-real-ip') || 'unknown';
  return sha256(ip).toString('hex');
}

// Ограничение попыток хранится в базе, поэтому работает между serverless-инстансами.
export async function loginBlocked(key: string): Promise<boolean> {
  const rows = await query<{ per_client: number; total: number }>(
    `SELECT count(*) FILTER (WHERE key = $1)::int AS per_client, count(*)::int AS total
       FROM login_attempts WHERE at > now() - make_interval(mins => $2)`,
    [key, LOGIN_WINDOW_MINUTES],
  );
  const row = rows[0];
  return (row?.per_client ?? 0) >= LOGIN_MAX_PER_CLIENT || (row?.total ?? 0) >= LOGIN_MAX_TOTAL;
}

export async function recordFailedLogin(key: string): Promise<void> {
  await query('INSERT INTO login_attempts (key) VALUES ($1)', [key]);
  await query("DELETE FROM login_attempts WHERE at < now() - interval '1 day'");
}

export async function clearFailedLogins(key: string): Promise<void> {
  await query('DELETE FROM login_attempts WHERE key = $1', [key]);
}

export function passwordMatches(input: string): boolean {
  const expected = process.env.APP_PASSWORD ?? '';
  if (!expected) throw new NotConfiguredError('APP_PASSWORD');
  return timingSafeEqual(sha256(input), sha256(expected));
}
