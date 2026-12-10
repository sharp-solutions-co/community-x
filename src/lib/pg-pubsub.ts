import { Client } from "pg";

export type DmRealtimeEvent =
  | {
      type: "message_created";
      conversationId: string;
      messageId: string;
      recipientIds: string[];
      createdAt: string;
    }
  | {
      type: "conversation_updated";
      conversationId: string;
      recipientIds: string[];
      createdAt: string;
    }
  | {
      type: "block_updated";
      recipientIds: string[];
      createdAt: string;
    }
  | {
      type: "resync";
      createdAt: string;
    };

type Listener = (event: DmRealtimeEvent) => void;

interface PubSubState {
  client: Client | null;
  connecting: Promise<void> | null;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  keepaliveTimer: ReturnType<typeof setInterval> | null;
  keepaliveInFlight: boolean;
  attempt: number;
  listeners: Map<string, Set<Listener>>;
}

const globalForPubSub = globalThis as unknown as {
  dmPubSubState: PubSubState | undefined;
};

const state: PubSubState =
  globalForPubSub.dmPubSubState ??
  {
    client: null,
    connecting: null,
    reconnectTimer: null,
    keepaliveTimer: null,
    keepaliveInFlight: false,
    attempt: 0,
    listeners: new Map(),
  };

if (process.env.NODE_ENV !== "production") {
  globalForPubSub.dmPubSubState = state;
}

function broadcastEvent(event: DmRealtimeEvent) {
  if (event.type === "resync") {
    for (const set of state.listeners.values()) {
      for (const listener of set) {
        listener(event);
      }
    }
    return;
  }

  for (const userId of event.recipientIds) {
    const set = state.listeners.get(userId);
    if (!set) continue;
    for (const listener of set) {
      listener(event);
    }
  }
}

function scheduleReconnect() {
  if (state.reconnectTimer || state.listeners.size === 0) return;

  const baseMs = Math.min(30_000, 1000 * 2 ** state.attempt);
  const jitterMs = Math.floor(Math.random() * 500);
  state.attempt = Math.min(state.attempt + 1, 5);

  state.reconnectTimer = setTimeout(() => {
    state.reconnectTimer = null;
    void ensureConnected();
  }, baseMs + jitterMs);
}

function stopKeepalive() {
  if (state.keepaliveTimer) {
    clearInterval(state.keepaliveTimer);
    state.keepaliveTimer = null;
  }
  state.keepaliveInFlight = false;
}

function retireClient(client: Client) {
  if (state.client === client) {
    state.client = null;
    stopKeepalive();
    void client.end().catch(() => undefined);
    scheduleReconnect();
  }
}

function startKeepalive() {
  if (state.keepaliveTimer) return;
  state.keepaliveTimer = setInterval(() => {
    const client = state.client;
    if (!client || state.listeners.size === 0 || state.keepaliveInFlight) return;
    state.keepaliveInFlight = true;
    let deadline: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      deadline = null;
      retireClient(client);
    }, 10_000);
    void client
      .query("SELECT 1")
      .catch(() => {
        retireClient(client);
      })
      .finally(() => {
        if (deadline) {
          clearTimeout(deadline);
          deadline = null;
        }
        state.keepaliveInFlight = false;
      });
  }, 60_000);
}

async function ensureConnected(): Promise<void> {
  if (state.client) {
    if (state.listeners.size > 0) {
      startKeepalive();
    }
    return;
  }
  if (state.connecting) {
    return state.connecting;
  }

  const connectionString =
    process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!connectionString) return;

  state.connecting = (async () => {
    const client = new Client({
      connectionString,
      keepAlive: true,
      connectionTimeoutMillis: 10_000,
      query_timeout: 10_000,
    });

    client.on("notification", (msg) => {
      if (msg.channel !== "dm_events" || !msg.payload) return;
      try {
        const parsed = JSON.parse(msg.payload) as DmRealtimeEvent;
        broadcastEvent(parsed);
      } catch {
        return;
      }
    });

    client.on("error", () => {
      retireClient(client);
    });

    client.on("end", () => {
      retireClient(client);
    });

    try {
      await client.connect();
      await client.query("LISTEN dm_events");
      state.client = client;
      state.attempt = 0;
      startKeepalive();
      broadcastEvent({
        type: "resync",
        createdAt: new Date().toISOString(),
      });
    } catch {
      await client.end().catch(() => undefined);
      scheduleReconnect();
    } finally {
      state.connecting = null;
    }
  })();

  return state.connecting;
}

export function isDmPubSubReady(): boolean {
  return Boolean(state.client);
}

export function subscribeDmEvents(
  userId: string,
  listener: Listener
): () => void {
  let set = state.listeners.get(userId);
  if (!set) {
    set = new Set();
    state.listeners.set(userId, set);
  }
  set.add(listener);

  void ensureConnected();

  return () => {
    const existing = state.listeners.get(userId);
    if (!existing) return;
    existing.delete(listener);
    if (existing.size === 0) {
      state.listeners.delete(userId);
    }
    if (state.listeners.size === 0) {
      stopKeepalive();
      if (state.reconnectTimer) {
        clearTimeout(state.reconnectTimer);
        state.reconnectTimer = null;
      }
    }
  };
}
