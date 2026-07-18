import type { AuditEvent, Profile } from "@/types/domain";
import { putEvent } from "./mockApi";

export async function logEvent(params: {
  user: string;
  profile: Profile;
  orderId?: string;
  action: string;
  before?: unknown;
  after?: unknown;
  justification?: string;
}) {
  const ev: AuditEvent = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    online: typeof navigator !== "undefined" ? navigator.onLine : true,
    device: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 80) : "server",
    ...params,
  };
  await putEvent(ev);
  return ev;
}
