import { listClasses } from '@/lib/data';
import { json, withOwner } from '@/lib/api';
import { isIsoDate, todayIso } from '@/lib/config';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return withOwner(req, async () => {
    const raw = new URL(req.url).searchParams.get('day');
    const day = isIsoDate(raw) ? raw : todayIso();
    const classes = await listClasses(day);
    return json({ day, classes });
  }, { mutating: false });
}
