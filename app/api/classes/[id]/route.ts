import { getClassDetail } from '@/lib/data';
import { BadRequest, json, toInt, withOwner } from '@/lib/api';
import { isIsoDate, todayIso } from '@/lib/config';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withOwner(req, async () => {
    const { id } = await params;
    const classId = toInt(id);
    const raw = new URL(req.url).searchParams.get('day');
    if (raw !== null && !isIsoDate(raw)) throw new BadRequest('day');
    const day = raw ?? todayIso();
    const detail = await getClassDetail(classId, day);
    if (!detail) return json({ error: 'not_found' }, 404);
    return json({ day, class: detail });
  }, { mutating: false });
}
