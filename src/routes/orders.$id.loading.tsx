import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Pause, Play, CheckCircle2, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { LoadingTimeline } from "@/components/LoadingTimeline";
import { getOrder, startLoading, finishLoading, pauseLoading, resumeLoading } from "@/services/api";
import { formatDateTime } from "@/lib/dates";
import { PAUSE_REASONS } from "@/config/status";
import type { Order, PauseReason } from "@/types/domain";
import { useActor } from "@/context/ProfileContext";
export const Route = createFileRoute("/orders/$id/loading")({
  head: () => ({ meta: [{ title: "Carregamento e pausas" }] }),
  component: LoadingPage,
});
function LoadingPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const actor = useActor();
  const [order, setOrder] = useState<Order | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [volume, setVolume] = useState(""),
    [occurrences, setOccurrences] = useState(""),
    [note, setNote] = useState(""),
    [pauseOpen, setPauseOpen] = useState(false),
    [reason, setReason] = useState<PauseReason>("almoco"),
    [pauseNote, setPauseNote] = useState("");
  const lock = useRef(false);
  const refresh = useCallback(async () => {
    const next = await getOrder(id);
    setOrder(next);
    return next;
  }, [id]);
  useEffect(() => {
    void refresh().catch((e) => setError(e.message));
  }, [refresh]);
  if (!order)
    return (
      <AppShell>
        <div className="notice">{error || "Carregando registro…"}</div>
      </AppShell>
    );
  const canOperate = ["admin", "operador"].includes(actor.profile);
  const paused = order.status === "carregamento_pausado",
    running = order.status === "em_carregamento",
    ready = order.status === "liberado_para_carregamento";
  const lastPause = [...order.loading.events].reverse().find((e) => e.type === "pausa");
  async function act(action: () => Promise<Order>, message: string, finish = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const result = await action();
      setOrder(result);
      setNote("");
      setPauseOpen(false);
      setPauseNote("");
      toast.success(message);
      if (finish) await nav({ to: "/orders/$id/top", params: { id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro na operação");
      await refresh();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">ACOMPANHAMENTO DO CARREGAMENTO</span>
          <h1 className="mt-2 font-semibold">Carregamento e pausas</h1>
          <p className="page-description">
            {order.code} · {order.placa} · Volume programado:{" "}
            {order.volumeProgramado.toLocaleString("pt-BR")} L
          </p>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="panel">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="text-xs text-muted-foreground">Início</p>
              <p className="mt-2 text-sm">{formatDateTime(order.loading.startedAt)}</p>
              <p className="mt-1 text-xs text-brand">
                {order.loading.startedBy || "Aguardando início"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Término</p>
              <p className="mt-2 text-sm">{formatDateTime(order.loading.finishedAt)}</p>
              <p className="mt-1 text-xs text-brand">
                {order.loading.finishedBy || "Em acompanhamento"}
              </p>
            </div>
          </div>
          {paused && (
            <div className="mt-6 rounded-xl border border-warn/40 bg-warn/5 p-4">
              <h2 className="font-medium text-warn">Carregamento pausado</h2>
              {lastPause && (
                <p className="page-description">
                  {PAUSE_REASONS[lastPause.reason || "outro"]} · {lastPause.user} ·{" "}
                  {formatDateTime(lastPause.at)}
                </p>
              )}
              <p className="mt-3 text-xs text-muted-foreground">
                A retomada pode ser feita pelo mesmo operador ou por outro operador autorizado.
              </p>
            </div>
          )}
          {(ready || paused) && (
            <div className="mt-6">
              <label className="field-label">
                {ready ? "Observação do início (opcional)" : "Observação da retomada (opcional)"}
                <textarea
                  className="form-input mt-2"
                  rows={3}
                  disabled={busy || !canOperate}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={busy || !canOperate}
                className="primary-button w-full mt-4"
                onClick={() =>
                  void act(
                    () => (ready ? startLoading(id, actor, note) : resumeLoading(id, note)),
                    ready ? "Carregamento iniciado" : "Carregamento retomado",
                  )
                }
              >
                <Play size={17} />
                {busy ? "Registrando…" : ready ? "Iniciar carregamento" : "Retomar carregamento"}
              </button>
            </div>
          )}
          {running && (
            <div className="mt-6 space-y-4">
              <button
                type="button"
                disabled={busy || !canOperate}
                className="secondary-button w-full text-warn"
                onClick={() => setPauseOpen(true)}
              >
                <Pause size={17} />
                Pausar carregamento
              </button>
              <label className="field-label">
                Volume carregado (L)
                <input
                  className="form-input mt-2"
                  type="number"
                  min="0.01"
                  step="0.01"
                  disabled={busy || !canOperate}
                  value={volume}
                  onChange={(e) => setVolume(e.target.value)}
                />
              </label>
              <label className="field-label">
                Ocorrências
                <input
                  className="form-input mt-2"
                  disabled={busy || !canOperate}
                  value={occurrences}
                  onChange={(e) => setOccurrences(e.target.value)}
                />
              </label>
              <label className="field-label">
                Observação da finalização
                <textarea
                  className="form-input mt-2"
                  rows={3}
                  disabled={busy || !canOperate}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={
                  busy || !canOperate || !Number.isFinite(Number(volume)) || Number(volume) <= 0
                }
                className="primary-button w-full"
                onClick={() =>
                  void act(
                    () =>
                      finishLoading(
                        id,
                        { volumeLoaded: Number(volume), occurrences, observation: note },
                        actor,
                      ),
                    "Carregamento finalizado",
                    true,
                  )
                }
              >
                <CheckCircle2 size={17} />
                {busy ? "Registrando…" : "Finalizar carregamento"}
              </button>
            </div>
          )}
          {!ready && !paused && !running && (
            <div className="notice mt-6">
              {order.loading.finishedAt
                ? "Carregamento encerrado. Consulte os registros ao lado."
                : "Aguarde a liberação da liderança para iniciar."}
            </div>
          )}
        </section>
        <section className="panel">
          <h2 className="font-medium mb-2">Histórico do carregamento</h2>
          <p className="page-description mb-5">
            Início, pausas, retomadas e término com os responsáveis e horários de cada ação.
          </p>
          <LoadingTimeline events={order.loading.events} />
        </section>
      </div>
      {pauseOpen && (
        <div className="modal-backdrop">
          <form
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pause-title"
            onSubmit={(e) => {
              e.preventDefault();
              void act(() => pauseLoading(id, reason, pauseNote), "Pausa registrada");
            }}
          >
            <div className="flex items-center justify-between">
              <h2 id="pause-title" className="text-xl font-semibold">
                Pausar carregamento
              </h2>
              <button
                type="button"
                aria-label="Fechar pausa"
                disabled={busy}
                onClick={() => setPauseOpen(false)}
              >
                <X size={20} />
              </button>
            </div>
            <p className="page-description">A pausa ficará registrada em nome de {actor.name}.</p>
            <label className="field-label mt-5">
              Motivo da pausa
              <select
                autoFocus
                className="form-input mt-2"
                disabled={busy}
                value={reason}
                onChange={(e) => setReason(e.target.value as PauseReason)}
              >
                {Object.entries(PAUSE_REASONS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-label mt-4">
              Observação da pausa
              <textarea
                className="form-input mt-2"
                rows={4}
                required={reason === "outro"}
                minLength={reason === "outro" ? 3 : undefined}
                disabled={busy}
                value={pauseNote}
                onChange={(e) => setPauseNote(e.target.value)}
              />
            </label>
            <button disabled={busy} className="primary-button mt-6 w-full">
              {busy ? "Registrando…" : "Confirmar pausa"}
            </button>
          </form>
        </div>
      )}
    </AppShell>
  );
}
