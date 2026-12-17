import { updateClass } from '@/lib/data';
import { BadRequest, json, readJson, toInt, withOwner } from '@/lib/api';
import { parseClassName } from '@/lib/classname';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withOwner(req, async () => {
    const { id } = await params;
    const classId = toInt(id);
    const body = await readJson(req);
    const patch: { name?: string; teacherName?: string | null; setTeacher?: boolean; needsReview?: boolean } = {};
    if (typeof body.name === 'string') {
      const name = body.name.trim();
      try {
        parseClassName(name);
      } catch {
        throw new BadRequest('name');
      }
      patch.name = name;
    }
    if (typeof body.teacherName === 'string' || body.teacherName === null) {
      const teacher = typeof body.teacherName === 'string' ? body.teacherName.trim() : '';
      patch.setTeacher = true;
      patch.teacherName = teacher ? teacher.slice(0, 200) : null;
    }
    if (typeof body.needsReview === 'boolean') patch.needsReview = body.needsReview;
    if (Object.keys(patch).length === 0) throw new BadRequest('body');
    const ok = await updateClass(classId, patch);
    return ok ? json({ ok: true }) : json({ error: 'not_found' }, 404);
  }, { mutating: true });
}
