// Вход по общему паролю (APP_PASSWORD). Телефон запоминает вход на 30 дней.
import { clearFailedLogins, clientKey, createSession, loginBlocked, missingEnv, passwordMatches, recordFailedLogin, sessionCookie, sessionSecret } from '@/lib/auth';
import { json, readJson, sameOrigin, withPublicErrors } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return withPublicErrors(async () => {
    const missing = missingEnv();
    if (missing.length) return json({ error: 'not_configured', missing }, 503);
    if (!sameOrigin(req)) return json({ error: 'forbidden' }, 403);

    const ip = clientKey(req);
    if (await loginBlocked(ip)) return json({ error: 'too_many_attempts' }, 429);

    const body = await readJson(req);
    const password = typeof body.password === 'string' ? body.password.slice(0, 500) : '';
    if (!password || !passwordMatches(password)) {
      await recordFailedLogin(ip);
      return json({ error: 'invalid' }, 401);
    }

    await clearFailedLogins(ip);
    const token = await createSession(sessionSecret());
    return new Response(JSON.stringify({ ok: true }), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Set-Cookie': sessionCookie(token),
      },
    });
  });
}
