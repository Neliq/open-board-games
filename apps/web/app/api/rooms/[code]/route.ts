import { joinRoom, moveInRoom, restartRoom, roomErrorResponse, startRoom, watchRoom } from '../../../../lib/rooms';

const KEEPALIVE_MS = 20_000;

/** Server-sent events: the caller's room snapshot now and after every change (`?token=`). */
export async function GET(req: Request, ctx: RouteContext<'/api/rooms/[code]'>) {
  const { code } = await ctx.params;
  const token = new URL(req.url).searchParams.get('token');
  const encoder = new TextEncoder();
  let stop = () => {};
  try {
    let send: (chunk: string) => void = () => {};
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        send = (chunk) => controller.enqueue(encoder.encode(chunk));
      },
      cancel() {
        stop();
      },
    });
    const unwatch = watchRoom(code, token, (s) => send(`data: ${JSON.stringify(s)}\n\n`));
    const ping = setInterval(() => send(': ping\n\n'), KEEPALIVE_MS);
    stop = () => {
      clearInterval(ping);
      unwatch();
    };
    req.signal.addEventListener('abort', stop);
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        // Stops reverse proxies (nginx, Traefik buffering middlewares) from holding events back.
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (e) {
    return roomErrorResponse(e);
  }
}

/** `{ action: 'join', name }` → `{ token }`; `start` (host, optional `map`), `move` (`move`), `restart`. */
export async function POST(req: Request, ctx: RouteContext<'/api/rooms/[code]'>) {
  const { code } = await ctx.params;
  try {
    const body = await req.json();
    switch (body?.action) {
      case 'join':
        return Response.json(joinRoom(code, body.name));
      case 'start':
        startRoom(code, body.token, body.map);
        break;
      case 'move':
        moveInRoom(code, body.token, body.move);
        break;
      case 'restart':
        restartRoom(code, body.token);
        break;
      default:
        return Response.json({ error: 'Unknown action.' }, { status: 400 });
    }
    return Response.json({ ok: true });
  } catch (e) {
    return roomErrorResponse(e);
  }
}
