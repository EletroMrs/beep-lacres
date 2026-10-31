import type { Order } from "@/types/domain";

export const ORDER_UPDATED = "lacres:order-updated";
const MAX_AGE = 3000;
const values = new Map<string, { order: Order; at: number }>();
const pending = new Map<string, Promise<Order>>();
const versions = new Map<string, number>();
export const sessionScope = () =>
  typeof window === "undefined" ? "" : sessionStorage.getItem("lacres.session") || "guest";
const keyFor = (id: string, scope: string) => `${scope}:${id}`;

export function clearOrderCache() {
  values.clear();
  pending.clear();
  versions.clear();
}
export function invalidateOrder(id: string, scope = sessionScope()) {
  const key = keyFor(id, scope);
  values.delete(key);
  pending.delete(key);
  versions.set(key, (versions.get(key) || 0) + 1);
}
export function publishOrder(order: Order, scope = sessionScope()) {
  if (typeof window === "undefined" || scope !== sessionScope()) return;
  const key = keyFor(order.id, scope);
  versions.set(key, (versions.get(key) || 0) + 1);
  values.set(key, { order, at: Date.now() });
  if (values.size > 64) {
    const first = values.keys().next().value;
    if (first) values.delete(first);
  }
  window.dispatchEvent(new CustomEvent(ORDER_UPDATED, { detail: { order, scope } }));
}
export function loadOrder(id: string, loader: () => Promise<Order>): Promise<Order> {
  if (typeof window === "undefined") return loader();
  const scope = sessionScope(),
    key = keyFor(id, scope),
    cached = values.get(key);
  if (cached && Date.now() - cached.at < MAX_AGE) return Promise.resolve(cached.order);
  const existing = pending.get(key);
  if (existing) return existing;
  const version = versions.get(key) || 0;
  const promise = loader()
    .then((order) => {
      if (scope !== sessionScope()) return order;
      if ((versions.get(key) || 0) !== version) {
        const latest = values.get(key);
        return latest ? latest.order : loadOrder(id, loader);
      }
      values.set(key, { order, at: Date.now() });
      return order;
    })
    .finally(() => {
      if (pending.get(key) === promise) pending.delete(key);
    });
  pending.set(key, promise);
  return promise;
}
