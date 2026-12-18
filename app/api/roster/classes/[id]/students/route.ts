import { addStudent } from '@/lib/data';
import { BadRequest, json, readJson, toInt, withOwner } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withOwner(req, async () => {
    const { id } = await params;
    const classId = toInt(id);
    const body = await readJson(req);
    const name = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    if (!name || name.length > 200) throw new BadRequest('name');
    const studentId = await addStudent(classId, name);
    return studentId ? json({ ok: true, id: studentId }) : json({ error: 'not_found' }, 404);
  }, { mutating: true });
}
