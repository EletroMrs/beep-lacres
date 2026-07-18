import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { finishLoading, getOrder, startLoading } from "@/services/api";
import type { Order } from "@/types/domain";
import { useActor } from "@/context/ProfileContext";

export const Route = createFileRoute("/orders/$id/loading")({
  head: () => ({ meta: [{ title: "Carregamento" }] }),
  component: LoadingPage,
});

function LoadingPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const actor = useActor();
  const [order, setOrder] = useState<Order | null>(null);
  const [volumeLoaded, setVolumeLoaded] = useState<string>("");
  const [occurrences, setOccurrences] = useState("");
  const [observation, setObservation] = useState("");

  const refresh = () => getOrder(id).then((o) => o && setOrder(o));
  useEffect(() => { void refresh(); }, [id]);
  if (!order) return <AppShell><div>Carregando...</div></AppShell>;

  async function start() {
    try { await startLoading(id, actor); toast.success("Carregamento iniciado"); await refresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }
  async function finish() {
    try {
      const v = Number(volumeLoaded);
      if (!v) return toast.error("Informe o volume carregado");
      await finishLoading(id, { volumeLoaded: v, occurrences, observation }, actor);
      toast.success("Carregamento finalizado");
      nav({ to: "/orders/$id/top", params: { id } });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }

  const inputCls = "w-full rounded-md border border-panel-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-brand focus:outline-none";

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-panel-border pb-4">
        <div>
          <div className="font-mono text-sm text-brand">{order.code}</div>
          <h1 className="text-2xl font-bold tracking-tight">Registro do carregamento</h1>
          <div className="text-xs text-muted-foreground mt-0.5">Volume programado: {order.volumeProgramado.toLocaleString("pt-BR")} L</div>
        </div>
        <div className="self-start sm:self-auto">
          <StatusBadge status={order.status} />
        </div>
      </div>

      <div className="rounded-lg border border-panel-border bg-panel p-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <div className="text-xs text-muted-foreground">Início</div>
            <div className="text-lg">{order.loading.startedAt ? new Date(order.loading.startedAt).toLocaleString("pt-BR") : "—"}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Término</div>
            <div className="text-lg">{order.loading.finishedAt ? new Date(order.loading.finishedAt).toLocaleString("pt-BR") : "—"}</div>
          </div>
        </div>

        {order.status === "liberado_para_carregamento" && (
          <button onClick={start} className="mt-4 w-full rounded-md bg-brand px-4 py-3 font-medium text-brand-foreground hover:bg-brand/90">
            Iniciar carregamento
          </button>
        )}

        {order.status === "em_carregamento" && (
          <div className="mt-4 space-y-3">
            <label className="text-xs">Volume carregado (L)
              <input type="number" value={volumeLoaded} onChange={(e) => setVolumeLoaded(e.target.value)} className={inputCls + " mt-1"} />
            </label>
            <label className="text-xs">Ocorrências
              <input value={occurrences} onChange={(e) => setOccurrences(e.target.value)} className={inputCls + " mt-1"} />
            </label>
            <label className="text-xs">Observações
              <textarea value={observation} onChange={(e) => setObservation(e.target.value)} rows={2} className={inputCls + " mt-1"} />
            </label>
            <button onClick={finish} className="w-full rounded-md bg-success px-4 py-3 font-medium text-background hover:bg-success/90">
              Finalizar carregamento
            </button>
          </div>
        )}

        {order.status !== "liberado_para_carregamento" && order.status !== "em_carregamento" && (
          <div className="mt-4 rounded bg-muted/20 p-3 text-sm text-muted-foreground">
            Carregamento já registrado. Prossiga para os lacres superiores.
          </div>
        )}
      </div>
    </AppShell>
  );
}
