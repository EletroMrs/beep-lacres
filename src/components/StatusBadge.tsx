import type { OrderStatus } from "@/types/domain";
import { STATUS_LABELS, STATUS_TONES } from "@/config/status";

const TONE_CLASS: Record<string, string> = {
  muted: "bg-muted/40 text-muted-foreground",
  info: "bg-brand/15 text-brand",
  warn: "bg-warn/15 text-warn",
  success: "bg-success/15 text-success",
  danger: "bg-danger/15 text-danger",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const tone = STATUS_TONES[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-medium ${TONE_CLASS[tone]}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {STATUS_LABELS[status]}
    </span>
  );
}
