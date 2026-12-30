import { scheduleIndexNow } from '../../../lib/indexnow';

export async function POST() {
  scheduleIndexNow(['/posts/hello', '/posts'], ['zh']);
  return Response.json({ ok: true });
}
