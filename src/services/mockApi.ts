import { openDB, type IDBPDatabase } from "idb";
import type { Order, AuditEvent, User } from "@/types/domain";

const DB_NAME = "seals-mvp";
const DB_VERSION = 1;

let dbp: Promise<IDBPDatabase> | null = null;
export function getDB() {
  if (!dbp) {
    dbp = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("orders")) db.createObjectStore("orders", { keyPath: "id" });
        if (!db.objectStoreNames.contains("events")) db.createObjectStore("events", { keyPath: "id" });
        if (!db.objectStoreNames.contains("users")) db.createObjectStore("users", { keyPath: "id" });
        if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "id" });
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
      },
    });
  }
  return dbp;
}

export async function listOrders(): Promise<Order[]> {
  const db = await getDB();
  const all = await db.getAll("orders");
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export async function getOrder(id: string): Promise<Order | undefined> {
  const db = await getDB();
  return db.get("orders", id);
}
export async function putOrder(order: Order) {
  const db = await getDB();
  await db.put("orders", order);
}
export async function deleteOrder(id: string) {
  const db = await getDB();
  await db.delete("orders", id);
}

export async function listEvents(orderId?: string): Promise<AuditEvent[]> {
  const db = await getDB();
  const all = (await db.getAll("events")) as AuditEvent[];
  const filtered = orderId ? all.filter((e) => e.orderId === orderId) : all;
  return filtered.sort((a, b) => b.at.localeCompare(a.at));
}
export async function putEvent(ev: AuditEvent) {
  const db = await getDB();
  await db.put("events", ev);
}

export async function listUsers(): Promise<User[]> {
  const db = await getDB();
  return db.getAll("users");
}
export async function putUser(u: User) {
  const db = await getDB();
  await db.put("users", u);
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await getDB();
  return db.get("meta", key);
}
export async function setMeta<T>(key: string, value: T) {
  const db = await getDB();
  await db.put("meta", value, key);
}

export async function nextOrderSequence(): Promise<number> {
  const db = await getDB();
  const tx = db.transaction("meta", "readwrite");
  const cur = ((await tx.store.get("orderSeq")) as number | undefined) ?? 0;
  const nxt = cur + 1;
  await tx.store.put(nxt, "orderSeq");
  await tx.done;
  return nxt;
}
