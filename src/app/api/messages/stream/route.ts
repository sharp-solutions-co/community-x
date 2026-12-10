import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";
import { subscribeDmEvents } from "@/lib/pg-pubsub";

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }
  if (isActivelyBanned(session.user)) {
    return new Response("Forbidden", { status: 403 });
  }

  const lastEventId = request.headers.get("last-event-id");
  const encoder = new TextEncoder();
  let closed = false;
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = null;
    }
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const sendFrame = (id: string, data: string) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`id: ${id}\nevent: dm\ndata: ${data}\n\n`)
          );
        } catch {
          cleanup();
        }
      };

      unsubscribe = subscribeDmEvents(session.user.id, (event) => {
        sendFrame(event.createdAt, JSON.stringify(event));
      });

      if (lastEventId) {
        sendFrame(
          new Date().toISOString(),
          JSON.stringify({
            type: "resync",
            createdAt: new Date().toISOString(),
          })
        );
      } else {
        try {
          controller.enqueue(encoder.encode(": connected\n\n"));
        } catch {
          cleanup();
          return;
        }
      }

      heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": heartbeat\n\n"));
        } catch {
          cleanup();
        }
      }, 25_000);

      request.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {
          return;
        }
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
