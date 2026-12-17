import { setClassChecked } from '@/lib/data';
import { BadRequest, json, readJson, toInt, withOwner } from '@/lib/api';
import { isIsoDate } from '@/lib/config';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withOwner(req, async () => {
    const { id } = await params;
    const classId = toInt(id);
    const body = await readJson(req);
    if (!isIsoDate(body.day) || typeof body.checked !== 'boolean') throw new BadRequest('body');
    await setClassChecked(classId, body.day, body.checked);
    return json({ ok: true, checked: body.checked });
  }, { mutating: true });
}
