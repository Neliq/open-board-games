import { createRoom, roomErrorResponse } from '../../../lib/rooms';

/** Opens a room: `{ gameId, name }` → `{ code, token }` (the caller is the host, seat p1). */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    return Response.json(createRoom(body?.gameId, body?.name));
  } catch (e) {
    return roomErrorResponse(e);
  }
}
