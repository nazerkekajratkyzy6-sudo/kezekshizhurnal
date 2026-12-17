import { getSettings, updateSettings } from '@/lib/data';
import { BadRequest, json, readJson, withOwner } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return withOwner(req, async () => json(await getSettings()), { mutating: false });
}

export async function PUT(req: Request) {
  return withOwner(req, async () => {
    const body = await readJson(req);
    const clean = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 200) : undefined);
    const schoolNameKz = clean(body.schoolNameKz);
    const schoolNameRu = clean(body.schoolNameRu);
    const defaultDutyName = clean(body.defaultDutyName);
    if (schoolNameKz === '' || schoolNameRu === '') throw new BadRequest('body');
    await updateSettings({ schoolNameKz, schoolNameRu, defaultDutyName });
    return json(await getSettings());
  }, { mutating: true });
}
