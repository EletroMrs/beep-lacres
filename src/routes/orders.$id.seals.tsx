import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { SealScanner } from "@/components/SealScanner";
import { StatusBadge } from "@/components/StatusBadge";
import { addExpectedSeal, getOrder, releaseForProduction, removeExpectedSeal } from "@/services/api";
import { ALL_POSITIONS, POSITION_LABELS, type Order, type SealPosition } from "@/types/domain";
import { useActor } from "@/context/ProfileContext";
import { Trash2 } from "lucide-react";

export const Route = createFileRoute("/orders/$id/seals")({
  head: () => ({ meta: [{ title: "Cadastro de Lacres" }] }),
  component: SealsPage,
});

function SealsPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const actor = useActor();
  const [order, setOrder] = useState<Order | null>(null);
  const [position, setPosition] = useState<SealPosition>("SAIDA_1");

  const refresh = () => getOrder(id).then((o) => o && setOrder(o));
  useEffect(() => { void refresh(); }, [id]);

  useEffect(() => {
    if (!order) return;
    const missing = ALL_POSITIONS.filter((p) => !order.expectedSeals.some((s) => s.position === p));
    if (missing.length && !missing.includes(position)) setPosition(missing[0]);
  }, [order?.expectedSeals.length]);

  if (!order) return <AppShell><div>Carregando...</div></AppShell>;

  const missing = ALL_POSITIONS.filter((p) => !order.expectedSeals.some((s) => s.position === p));

  async function onScan(code: string, manual: boolean, justification?: string) {
    await addExpectedSeal(id, position, code, { manual, justification, actor });
    toast.success(`${POSITION_LABELS[position]} cadastrado`);
    await refresh();
  }

  async function onRemove(p: SealPosition) {
    await removeExpectedSeal(id, p, actor);
    toast.success("Removido");
    await refresh();
  }

  async function onRelease() {
    try {
      await releaseForProduction(id, actor);
      toast.success("Ordem liberada para conferência da produção");
      nav({ to: "/" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    }
  }

  const canEdit = actor.profile === "cadastro" || actor.profile === "admin";

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-panel-border pb-4">
        <div>
          <div className="font-mono text-sm text-brand">{order.code}</div>
          <h1 className="text-2xl font-bold tracking-tight">Cadastro dos 7 lacres esperados</h1>
          <div className="text-xs text-muted-foreground mt-0.5">Placa {order.placa} · Tanque {order.tanque} · {order.destino}</div>
        </div>
        <div className="self-start sm:self-auto">
          <StatusBadge status={order.status} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-panel-border bg-panel p-4">
          <div className="mb-3 text-sm font-medium">Posição a cadastrar</div>
          <div className="mb-3 grid grid-cols-3 sm:grid-cols-4 gap-2">
            {ALL_POSITIONS.map((p) => {
              const filled = order.expectedSeals.some((s) => s.position === p);
              return (
                <button
                  key={p}
                  onClick={() => setPosition(p)}
                  disabled={filled}
                  className={`rounded-md border p-2.5 text-xs font-semibold transition active:scale-95 ${
                    filled
                      ? "border-success/40 bg-success/10 text-success"
                      : position === p
                        ? "border-brand bg-brand/20 text-foreground"
                        : "border-panel-border bg-panel-elev text-muted-foreground hover:border-brand"
                  }`}
                >
                  {POSITION_LABELS[p]}
                </button>
              );
            })}
          </div>
          {canEdit ? (
            missing.length > 0 ? (
              <SealScanner onScan={onScan} placeholder={`Bipe/digite o lacre da ${POSITION_LABELS[position]}`} />
            ) : (
              <div className="rounded bg-success/10 p-4 text-center text-success">Todos os 7 lacres cadastrados</div>
            )
          ) : (
            <div className="rounded bg-warn/10 p-4 text-sm text-warn">Somente perfil Cadastro/Expedição pode cadastrar lacres.</div>
          )}
        </div>

        <div className="rounded-lg border border-panel-border bg-panel p-4">
          <div className="mb-3 text-sm font-medium">Lacres cadastrados ({order.expectedSeals.length}/7)</div>
          <div className="space-y-1">
            {ALL_POSITIONS.map((p) => {
              const s = order.expectedSeals.find((x) => x.position === p);
              return (
                <div key={p} className="flex items-center justify-between rounded border border-panel-border bg-panel-elev px-3 py-2">
                  <div className="flex items-center gap-3">
                    <div className="w-16 text-xs text-muted-foreground">{POSITION_LABELS[p]}</div>
                    <div className="font-mono text-sm">{s?.code ?? "—"}</div>
                    {s?.manual && <span className="rounded bg-warn/20 px-1.5 text-[10px] text-warn">MANUAL</span>}
                  </div>
                  {s && canEdit && (
                    <button onClick={() => onRemove(p)} className="text-muted-foreground hover:text-danger">
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <button
            onClick={onRelease}
            disabled={order.expectedSeals.length !== 7 || !canEdit}
            className="mt-4 w-full rounded-md bg-success px-4 py-3 font-medium text-background hover:bg-success/90 disabled:opacity-40"
          >
            Liberar para conferência da produção
          </button>
        </div>
      </div>
    </AppShell>
  );
}
