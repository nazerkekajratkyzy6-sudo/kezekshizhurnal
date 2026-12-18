import { getRoster } from '@/lib/data';
import { json, withOwner } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return withOwner(req, async () => json({ classes: await getRoster() }), { mutating: false });
}
