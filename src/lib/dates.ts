const ZONE = "America/Sao_Paulo";
// Accept Postgres text timestamps consistently on tablet browsers as well as desktop.
function timestampDate(value: string): Date {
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
