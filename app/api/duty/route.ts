import { getDutyName, setDutyName } from '@/lib/data';
import { BadRequest, json, readJson, withOwner } from '@/lib/api';
import { isIsoDate, todayIso } from '@/lib/config';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return withOwner(req, async () => {
    const raw = new URL(req.url).searchParams.get('day');
    if (raw !== null && !isIsoDate(raw)) throw new BadRequest('day');
    const day = raw ?? todayIso();
    return json({ day, name: await getDutyName(day) });
  }, { mutating: false });
}

export async function PUT(req: Request) {
  return withOwner(req, async () => {
    const body = await readJson(req);
    if (!isIsoDate(body.day) || typeof body.name !== 'string') throw new BadRequest('body');
    const name = body.name.trim().slice(0, 200);
    await setDutyName(body.day, name);
    return json({ ok: true, name });
  }, { mutating: true });
}
