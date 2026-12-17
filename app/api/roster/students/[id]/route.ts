import { updateStudent } from '@/lib/data';
import { BadRequest, json, readJson, toInt, withOwner } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withOwner(req, async () => {
    const { id } = await params;
    const studentId = toInt(id);
    const body = await readJson(req);
    const patch: { fullName?: string; needsReview?: boolean; homeSchooling?: boolean } = {};
    if (typeof body.fullName === 'string') {
      const name = body.fullName.trim();
      if (!name || name.length > 200) throw new BadRequest('name');
      patch.fullName = name;
    }
    if (typeof body.needsReview === 'boolean') patch.needsReview = body.needsReview;
    if (typeof body.homeSchooling === 'boolean') patch.homeSchooling = body.homeSchooling;
    if (Object.keys(patch).length === 0) throw new BadRequest('body');
    const ok = await updateStudent(studentId, patch);
    return ok ? json({ ok: true }) : json({ error: 'not_found' }, 404);
  }, { mutating: true });
}
