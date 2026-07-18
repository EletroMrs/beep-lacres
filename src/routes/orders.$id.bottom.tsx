import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { SealScanner } from "@/components/SealScanner";
import { StatusBadge } from "@/components/StatusBadge";
import { applySeal, getOrder } from "@/services/api";
import { BOTTOM_POSITIONS, POSITION_LABELS, type Order, type SealPosition } from "@/types/domain";
import { useActor } from "@/context/ProfileContext";

export const Route = createFileRoute("/orders/$id/bottom")({
  head: () => ({ meta: [{ title: "Lacres Inferiores" }] }),
  component: BottomPage,
});

function BottomPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const actor = useActor();
  const [order, setOrder] = useState<Order | null>(null);
  const [pos, setPos] = useState<SealPosition>("SAIDA_1");

  const refresh = () => getOrder(id).then((o) => o && setOrder(o));
  useEffect(() => { void refresh(); }, [id]);
  useEffect(() => {
    if (!order) return;
    const missing = BOTTOM_POSITIONS.filter((p) => !order.appliedSeals.some((a) => a.position === p));
    if (missing.length && !missing.includes(pos)) setPos(missing[0]);
  }, [order?.appliedSeals.length]);
  if (!order) return <AppShell><div>Carregando...</div></AppShell>;

  const missing = BOTTOM_POSITIONS.filter((p) => !order.appliedSeals.some((a) => a.position === p));

  async function onScan(code: string) {
    try {
      await applySeal(id, pos, code, actor);
      toast.success(`${POSITION_LABELS[pos]} aplicado`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
      await refresh();
      throw e;
    }
  }

  const done = missing.length === 0;

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-panel-border pb-4">
        <div>
          <div className="font-mono text-sm text-brand">{order.code}</div>
          <h1 className="text-2xl font-bold tracking-tight">Aplicação dos 4 lacres inferiores</h1>
        </div>
        <div className="self-start sm:self-auto">
          <StatusBadge status={order.status} />
        </div>
      </div>

      {order.status === "bloqueado_divergencia" && (
        <div className="mb-4 rounded-md border border-danger bg-danger/10 p-4 text-danger">{order.blockReason}</div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-panel-border bg-panel p-4">
          <div className="mb-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {BOTTOM_POSITIONS.map((p) => {
              const applied = order.appliedSeals.some((a) => a.position === p);
              return (
                <button key={p} onClick={() => setPos(p)} disabled={applied}
                  className={`rounded-md border p-2.5 text-xs font-semibold transition active:scale-95 ${
                    applied ? "border-success/40 bg-success/10 text-success"
                      : pos === p ? "border-brand bg-brand/20 text-foreground"
                      : "border-panel-border bg-panel-elev text-muted-foreground hover:border-brand"
                  }`}>
                  {POSITION_LABELS[p]}
                </button>
              );
            })}
          </div>
          {!done ? (
            <SealScanner onScan={onScan} placeholder={`Bipe o lacre físico para ${POSITION_LABELS[pos]}`} />
          ) : (
            <div className="rounded bg-success/10 p-4 text-center text-success">4 lacres inferiores aplicados</div>
          )}
        </div>

        <div className="rounded-lg border border-panel-border bg-panel p-4">
          <div className="mb-3 text-sm font-medium">Aplicados</div>
          {BOTTOM_POSITIONS.map((p) => {
            const a = order.appliedSeals.find((x) => x.position === p);
            const e = order.expectedSeals.find((x) => x.position === p);
            return (
              <div key={p} className="mb-1 flex items-center justify-between rounded border border-panel-border bg-panel-elev px-3 py-2">
                <div className="text-xs text-muted-foreground">{POSITION_LABELS[p]}</div>
                <div className="font-mono text-sm">{a?.code ?? <span className="text-muted-foreground">esperado: {e?.code}</span>}</div>
              </div>
            );
          })}
          {done && (
            <button onClick={() => nav({ to: "/orders/$id/release", params: { id } })}
              className="mt-4 w-full rounded-md bg-success px-4 py-3 font-medium text-background hover:bg-success/90">
              Prosseguir para liberação da liderança
            </button>
          )}
        </div>
      </div>
    </AppShell>
  );
}
