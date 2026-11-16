import type { Order } from "@/types/domain";

const ZONE = "America/Sao_Paulo";
// Accept Postgres text timestamps consistently on tablet browsers as well as desktop.
export function timestampDate(value: string): Date {
  return new Date(
    value
      .replace(/^(\d{4}-\d{2}-\d{2}) /, "$1T")
      .replace(/(\.\d{3})\d+/, "$1")
      .replace(/([+-]\d{2})$/, "$1:00"),
  );
}
export function parseBRDate(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return null;
  const [, day, month, year] = match;
  const y = Number(year),
    m = Number(month),
    d = Number(day);
  if (
    y < 1900 ||
    y > 9999 ||
    m < 1 ||
    m > 12 ||
    d < 1 ||
    d > new Date(Date.UTC(y, m, 0)).getUTCDate()
  )
    return null;
  return `${year}-${month}-${day}`;
}
export function formatDate(value?: string | null): string {
  if (!value) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-");
    return `${d}/${m}/${y}`;
  }
  const date = timestampDate(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("pt-BR", {
        timeZone: ZONE,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(date);
}
export function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const date = timestampDate(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("pt-BR", {
        timeZone: ZONE,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }).format(date);
}
export function todayISO(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return ["year", "month", "day"]
    .map((type) => parts.find((p) => p.type === type)?.value)
    .join("-");
}
export function addCalendarMonths(value: string, months = 3): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const [y, m, d] = value.split("-").map(Number);
  if (!parseBRDate(`${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`)) return "";
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const day = Math.min(
    d,
    new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate(),
  );
  return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
export function hygieneState(
  value: string,
  today = todayISO(),
): "missing" | "future" | "expired" | "valid" {
  const due = addCalendarMonths(value);
  if (!due) return "missing";
  if (value > today) return "future";
  return due <= today ? "expired" : "valid";
}

/**
 * Formata número de RG no padrão "50.776.882-6" (suporta dígito verificador numérico ou X).
 */
export function formatRG(value?: string | null): string {
  if (!value) return "";
  const raw = value.toUpperCase().replace(/[^0-9X]/g, "");
  // Keep only digits for the first 8 positions and allow digit or X on the 9th position
  const body = raw.slice(0, 8).replace(/[^0-9]/g, "");
  const lastChar = raw.length >= 9 ? raw.slice(8, 9) : "";
  const clean = body + lastChar;
  if (clean.length <= 2) return clean;
  if (clean.length <= 5) return `${clean.slice(0, 2)}.${clean.slice(2)}`;
  if (clean.length <= 8) return `${clean.slice(0, 2)}.${clean.slice(2, 5)}.${clean.slice(5)}`;
  return `${clean.slice(0, 2)}.${clean.slice(2, 5)}.${clean.slice(5, 8)}-${clean.slice(8, 9)}`;
}

/**
 * Formata duração em dias, horas e minutos (se >= 24h) ou horas e minutos (se < 24h).
 */
export function formatDetailedDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "1 min";
  const totalMinutes = Math.max(1, Math.round(ms / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    const dayLabel = `${days} ${days === 1 ? "dia" : "dias"}`;
    const parts = [dayLabel];
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0 || hours === 0) parts.push(`${minutes}min`);
    return parts.join(" ");
  }
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, "0")}min`;
  }
  return `${minutes} min`;
}

/**
 * Calcula o tempo total da operação (do início ao fim), tempo em pausa e tempo efetivo líquido.
 */
export function computeOrderTiming(order: Order) {
  const startDate = order.createdAt ? timestampDate(order.createdAt) : null;
  const endRaw = order.finalizedAt || order.gateFinishedAt;
  const endDate = endRaw ? timestampDate(endRaw) : new Date();

  const startMs =
    startDate && !Number.isNaN(startDate.getTime()) ? startDate.getTime() : Date.now();
  const endMs = endDate && !Number.isNaN(endDate.getTime()) ? endDate.getTime() : Date.now();
  const totalElapsedMs = Math.max(0, endMs - startMs);

  let pausedMs = 0;
  let pauseStartMs: number | null = null;
  const events = order.loading?.events || [];

  for (const ev of events) {
    const evTime = ev.at ? timestampDate(ev.at).getTime() : NaN;
    if (Number.isNaN(evTime)) continue;
    if (ev.type === "pausa" && pauseStartMs === null) {
      pauseStartMs = evTime;
    } else if ((ev.type === "retomada" || ev.type === "finalizacao") && pauseStartMs !== null) {
      if (evTime > pauseStartMs) {
        pausedMs += evTime - pauseStartMs;
      }
      pauseStartMs = null;
    }
  }
  if (pauseStartMs !== null && endMs > pauseStartMs) {
    pausedMs += endMs - pauseStartMs;
  }

  const effectiveMs = Math.max(0, totalElapsedMs - pausedMs);
  return {
    totalElapsedMs,
    pausedMs,
    effectiveMs,
    totalFormatted: formatDetailedDuration(totalElapsedMs),
    pausedFormatted: pausedMs > 0 ? formatDetailedDuration(pausedMs) : "Sem pausas",
    effectiveFormatted: formatDetailedDuration(effectiveMs),
  };
}

export interface FilledPeriodBucket {
  count: number;
  liters: number;
  fromISO: string;
  toISO: string;
}

export interface FilledStatsSummary {
  day: FilledPeriodBucket;
  week: FilledPeriodBucket;
  month: FilledPeriodBucket;
  year: FilledPeriodBucket;
}

export function isOrderFilled(order: Order): boolean {
  if (order.status === "cancelado") return false;
  return order.status === "finalizado" || Boolean(order.loading?.finishedAt);
}

export function getOrderFilledVolume(order: Order): number {
  const loaded = Number(order.loading?.volumeLoaded ?? 0);
  if (Number.isFinite(loaded) && loaded > 0) return loaded;
  const planned = Number(order.volumeProgramado ?? 0);
  return Number.isFinite(planned) && planned > 0 ? planned : 0;
}

export function getOrderFilledDateISO(order: Order): string {
  const raw =
    order.loading?.finishedAt || order.finalizedAt || order.gateFinishedAt || order.createdAt;
  if (raw) {
    const dt = timestampDate(raw);
    if (!Number.isNaN(dt.getTime())) {
      return todayISO(dt);
    }
  }
  if (order.data && /^\d{4}-\d{2}-\d{2}$/.test(order.data)) {
    return order.data;
  }
  return todayISO();
}

function formatUTCDateISO(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/**
 * Calcula a quantidade de carretas envasadas e o volume total em litros (LTs)
 * no dia, na semana, no mês e no ano atual (fuso America/Sao_Paulo).
 */
export function computeFilledStats(orders: Order[], now = new Date()): FilledStatsSummary {
  const todayStr = todayISO(now);
  const [y, m, d] = todayStr.split("-").map(Number);
  const utcToday = new Date(Date.UTC(y, m - 1, d));
  const dow = utcToday.getUTCDay(); // 0 (Dom) .. 6 (Sáb)
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(Date.UTC(y, m - 1, d + diffToMonday));
  const sunday = new Date(Date.UTC(y, m - 1, d + diffToMonday + 6));

  const weekStartStr = formatUTCDateISO(monday);
  const weekEndStr = formatUTCDateISO(sunday);
  const monthPrefix = todayStr.slice(0, 7);
  const yearPrefix = todayStr.slice(0, 4);
  const monthStartStr = `${monthPrefix}-01`;
  const yearStartStr = `${yearPrefix}-01-01`;

  const summary: FilledStatsSummary = {
    day: { count: 0, liters: 0, fromISO: todayStr, toISO: todayStr },
    week: { count: 0, liters: 0, fromISO: weekStartStr, toISO: weekEndStr },
    month: { count: 0, liters: 0, fromISO: monthStartStr, toISO: todayStr },
    year: { count: 0, liters: 0, fromISO: yearStartStr, toISO: todayStr },
  };

  for (const order of orders) {
    if (!isOrderFilled(order)) continue;
    const dateISO = getOrderFilledDateISO(order);
    const vol = getOrderFilledVolume(order);

    if (dateISO === todayStr) {
      summary.day.count += 1;
      summary.day.liters += vol;
    }
    if (dateISO >= weekStartStr && dateISO <= weekEndStr) {
      summary.week.count += 1;
      summary.week.liters += vol;
    }
    if (dateISO.startsWith(monthPrefix)) {
      summary.month.count += 1;
      summary.month.liters += vol;
    }
    if (dateISO.startsWith(yearPrefix)) {
      summary.year.count += 1;
      summary.year.liters += vol;
    }
  }

  return summary;
}
