import { getDB } from "./mockApi";

export interface QueueEntry {
  id: string;
  at: string;
  action: string;
  payload: unknown;
  synced: boolean;
}

export async function enqueue(action: string, payload: unknown) {
  const db = await getDB();
  const entry: QueueEntry = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    action,
    payload,
    synced: navigator.onLine,
  };
  await db.put("outbox", entry);
  return entry;
}

export async function pendingCount(): Promise<number> {
  const db = await getDB();
  const all = (await db.getAll("outbox")) as QueueEntry[];
  return all.filter((e) => !e.synced).length;
}

export async function drain() {
  if (!navigator.onLine) return;
  const db = await getDB();
  const all = (await db.getAll("outbox")) as QueueEntry[];
  for (const e of all) {
    if (!e.synced) {
      e.synced = true;
      await db.put("outbox", e);
    }
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    void drain();
  });
}
