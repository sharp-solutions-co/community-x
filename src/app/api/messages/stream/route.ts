import { eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { session as sessionTable, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";
import {
  type DmRealtimeEvent,
  isDmPubSubReady,
  subscribeDmEvents,
} from "@/lib/pg-pubsub";

const authErrorHeaders = {
  "Cache-Control": "private, no-store",
};

async function isStreamSessionValid(
  sessionId: string,
  expectedUserId: string
): Promise<boolean> {
  try {
    const rows = await db.transaction(
      async (tx) => {
        await tx.execute(sql`SET LOCAL statement_timeout = 4000`);
        return tx
          .select({
            userId: user.id,
            expiresAt: sessionTable.expiresAt,
            banned: user.banned,
            banExpires: user.banExpires,
          })
          .from(sessionTable)
          .innerJoin(user, eq(sessionTable.userId, user.id))
          .where(eq(sessionTable.id, sessionId))
          .limit(1);
      },
      { accessMode: "read only" }
    );
    const row = rows[0];
    if (!row) return false;
    if (row.userId !== expectedUserId) return false;
    if (row.expiresAt.getTime() <= Date.now()) return false;
    if (isActivelyBanned(row)) return false;
    return true;
  } catch {
    return false;
  }
}

async function authorizeStream() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return {
      error: new Response("Unauthorized", {
        status: 401,
        headers: authErrorHeaders,
      }),
    };
  }
  if (isActivelyBanned(session.user)) {
    return {
      error: new Response("Forbidden", {
        status: 403,
        headers: authErrorHeaders,
      }),
    };
  }
  return { session };
}

const sseHeaders = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "private, no-store, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
};

export async function HEAD() {
  const authResult = await authorizeStream();
  if ("error" in authResult) {
    return authResult.error;
  }
  return new Response(null, { status: 200, headers: sseHeaders });
}

export async function GET(request: Request) {
  const authResult = await authorizeStream();
  if ("error" in authResult) {
    return authResult.error;
  }
  const { session } = authResult;

  const lastEventId = request.headers.get("last-event-id");
  const encoder = new TextEncoder();
  let closed = false;
  let pendingResync = false;
  let authCheckInFlight = false;
  let queuedAuthResync = false;
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let onAbort: (() => void) | null = null;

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
    if (onAbort) {
      request.signal.removeEventListener("abort", onAbort);
      onAbort = null;
    }
  };

  const stream = new ReadableStream<Uint8Array>(
    {
      start(controller) {
        if (request.signal.aborted) {
          controller.close();
          return;
        }

        const sendFrame = (id: string, data: string) => {
          if (closed) return;
          if ((controller.desiredSize ?? 0) <= 0) {
            pendingResync = true;
            return;
          }
          try {
            controller.enqueue(
              encoder.encode(`id: ${id}\nevent: dm\ndata: ${data}\n\n`)
            );
          } catch {
            cleanup();
          }
        };

        const verifyAndEmit = async (initialEvent: DmRealtimeEvent) => {
          if (closed) return;
          if (authCheckInFlight) {
            queuedAuthResync = true;
            return;
          }
          authCheckInFlight = true;
          try {
            let nextEvent: DmRealtimeEvent | null = initialEvent;
            while (nextEvent && !closed) {
              let authTimer: ReturnType<typeof setTimeout> | null = null;
              const isValid = await Promise.race([
                isStreamSessionValid(session.session.id, session.user.id),
                new Promise<false>((resolve) => {
                  authTimer = setTimeout(() => resolve(false), 5_000);
                }),
              ]).finally(() => {
                if (authTimer) clearTimeout(authTimer);
              });
              if (closed) return;
              if (!isValid) {
                cleanup();
                try {
                  controller.error(new Error("Unauthorized"));
                } catch {
                  return;
                }
                return;
              }
              const hadQueued = queuedAuthResync;
              queuedAuthResync = false;
              const eventToSend: DmRealtimeEvent = hadQueued
                ? { type: "resync", createdAt: new Date().toISOString() }
                : nextEvent;
              sendFrame(eventToSend.createdAt, JSON.stringify(eventToSend));
              if (queuedAuthResync && !closed) {
                queuedAuthResync = false;
                nextEvent = {
                  type: "resync",
                  createdAt: new Date().toISOString(),
                };
              } else {
                nextEvent = null;
              }
            }
          } finally {
            authCheckInFlight = false;
          }
        };

        unsubscribe = subscribeDmEvents(session.user.id, (event) => {
          void verifyAndEmit(event);
        });

        if (lastEventId || isDmPubSubReady()) {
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
          if ((controller.desiredSize ?? 0) <= 0) return;
          try {
            controller.enqueue(encoder.encode(": heartbeat\n\n"));
          } catch {
            cleanup();
          }
        }, 25_000);

        onAbort = () => {
          cleanup();
          try {
            controller.close();
          } catch {
            return;
          }
        };
        request.signal.addEventListener("abort", onAbort, { once: true });
      },
      pull(controller) {
        if (closed || !pendingResync) return;
        if ((controller.desiredSize ?? 0) <= 0) return;
        pendingResync = false;
        const nowIso = new Date().toISOString();
        try {
          controller.enqueue(
            encoder.encode(
              `id: ${nowIso}\nevent: dm\ndata: ${JSON.stringify({
                type: "resync",
                createdAt: nowIso,
              })}\n\n`
            )
          );
        } catch {
          cleanup();
        }
      },
      cancel() {
        cleanup();
      },
    },
    new CountQueuingStrategy({ highWaterMark: 32 })
  );

  return new Response(stream, {
    headers: sseHeaders,
  });
}
