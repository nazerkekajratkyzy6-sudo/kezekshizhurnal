import { clearSessionCookie, deleteSession, readCookie, SESSION_COOKIE, sessionSecret } from '@/lib/auth';
import { json, sameOrigin, withPublicErrors } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return withPublicErrors(async () => {
    if (!sameOrigin(req)) return json({ error: 'forbidden' }, 403);
    const token = readCookie(req, SESSION_COOKIE);
    if (token) await deleteSession(token, sessionSecret());
    return new Response(JSON.stringify({ ok: true }), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Set-Cookie': clearSessionCookie(),
      },
    });
  });
}
