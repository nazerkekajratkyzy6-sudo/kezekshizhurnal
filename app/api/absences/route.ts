import { deleteAbsence, upsertAbsence } from '@/lib/data';
import { BadRequest, json, readJson, toInt, withOwner } from '@/lib/api';
import { isIsoDate, isReason } from '@/lib/config';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return withOwner(req, async () => {
    const body = await readJson(req);
    const studentId = toInt(body.studentId);
    if (!isIsoDate(body.day) || !isReason(body.reason)) throw new BadRequest('body');
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 300) : null;
    if (body.reason === 'other' && !note) return json({ error: 'note_required' }, 400);

    const ok = await upsertAbsence(studentId, body.day, body.reason, note);
    if (!ok) return json({ error: 'not_in_list' }, 409);
    return json({ ok: true });
  }, { mutating: true });
}

export async function DELETE(req: Request) {
  return withOwner(req, async () => {
    const body = await readJson(req);
    const studentId = toInt(body.studentId);
    if (!isIsoDate(body.day)) throw new BadRequest('body');
    await deleteAbsence(studentId, body.day);
    return json({ ok: true });
  }, { mutating: true });
}
