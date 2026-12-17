import { getDutyName, getSettings } from '@/lib/data';
import { json, withOwner } from '@/lib/api';
import { todayIso } from '@/lib/config';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return withOwner(req, async () => {
    const day = todayIso();
    const settings = await getSettings();
    const dutyName = await getDutyName(day);
    return json({ day, settings, dutyName });
  }, { mutating: false });
}
