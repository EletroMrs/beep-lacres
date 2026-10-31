import { Play, Pause, CheckCircle2 } from "lucide-react";
import { formatDateTime } from "@/lib/dates";
import { LOADING_EVENT_LABELS, PAUSE_REASONS } from "@/config/status";
import type { LoadingEvent } from "@/types/domain";
export function LoadingTimeline({ events }: { events: LoadingEvent[] }) {
  if (!events.length)
    return (
      <p className="text-sm text-muted-foreground">Nenhum evento de carregamento registrado.</p>
    );
  return (
    <ol className="space-y-3">
      {events.map((event) => (
        <li
          key={event.id}
          className="flex gap-3 rounded-xl border border-panel-border bg-panel-elev/30 p-4"
        >
          <span
            className={`section-icon shrink-0 ${event.type === "pausa" ? "text-warn" : event.type === "finalizacao" ? "text-success" : ""}`}
          >
            {event.type === "pausa" ? (
              <Pause size={18} />
            ) : event.type === "finalizacao" ? (
              <CheckCircle2 size={18} />
            ) : (
              <Play size={18} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap justify-between gap-2">
              <h3 className="text-sm font-medium">{LOADING_EVENT_LABELS[event.type]}</h3>
              <time className="text-[11px] text-muted-foreground">{formatDateTime(event.at)}</time>
            </div>
            <p className="mt-1 text-xs text-brand">{event.user}</p>
            {event.reason && (
              <p className="mt-2 text-xs text-warn">
                Motivo: {PAUSE_REASONS[event.reason] || event.reason}
              </p>
            )}
            {event.observation && (
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                {event.observation}
              </p>
            )}
            {event.volumeLoaded != null && (
              <p className="mt-2 text-xs">Volume: {event.volumeLoaded.toLocaleString("pt-BR")} L</p>
            )}
            {event.occurrences && (
              <p className="mt-2 text-xs text-muted-foreground">Ocorrências: {event.occurrences}</p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
