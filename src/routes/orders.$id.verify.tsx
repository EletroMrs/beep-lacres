import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { SealScanner } from "@/components/SealScanner";
import { StatusBadge } from "@/components/StatusBadge";
import { getOrder, verifyInitialSeal } from "@/services/api";
import type { Order } from "@/types/domain";
import { useActor } from "@/context/ProfileContext";
import { Check } from "lucide-react";

export const Route = createFileRoute("/orders/$id/verify")({
  head: () => ({ meta: [{ title: "Conferência Inicial" }] }),
  component: VerifyPage,
});

function VerifyPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const actor = useActor();
  const [order, setOrder] = useState<Order | null>(null);

  const refresh = useCallback(() => getOrder(id).then((o) => o && setOrder(o)), [id]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  if (!order)
    return (
      <AppShell>
        <div>Carregando...</div>
      </AppShell>
    );

  async function onScan(code: string) {
    try {
      const result = await verifyInitialSeal(id, code, actor);
      setOrder(result);
      toast.success("Lacre conferido");
      if (result.verifiedSeals.length === 6) nav({ to: "/orders/$id/checklist", params: { id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
      await refresh();
      throw e;
    }
  }

  const done = order.verifiedSeals.length === 6;

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-panel-border pb-4">
        <div>
          <div className="font-mono text-sm text-brand">{order.code}</div>
          <h1 className="text-2xl font-bold tracking-tight">Conferência inicial da produção</h1>
          <div className="text-xs text-muted-foreground mt-0.5">
            Confira fisicamente os 6 lacres recebidos, em qualquer ordem.
          </div>
        </div>
        <div className="self-start sm:self-auto">
          <StatusBadge status={order.status} />
        </div>
      </div>

      {order.status === "bloqueado_divergencia" && (
        <div className="mb-4 rounded-md border border-danger bg-danger/10 p-4 text-danger">
          Divergência: {order.blockReason}. Acione o administrador para resolver antes de continuar.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-panel-border bg-panel p-4">
          <div className="mb-3 text-sm font-medium">
            Progresso: {order.verifiedSeals.length} de 6 lacres conferidos
          </div>
          <SealScanner
            disabled={
              done ||
              order.status !== "aguardando_conferencia_inicial" ||
              !["operador", "admin"].includes(actor.profile)
            }
            onScan={onScan}
            placeholder="Bipe o lacre físico recebido"
          />
          {done && (
            <button
              onClick={() => nav({ to: "/orders/$id/checklist", params: { id } })}
              className="mt-4 w-full rounded-md bg-success px-4 py-3 font-medium text-background hover:bg-success/90"
            >
              Prosseguir para o checklist
            </button>
          )}
        </div>

        <div className="rounded-lg border border-panel-border bg-panel p-4">
          <div className="mb-3 text-sm font-medium">Conferência dos lacres</div>
          <div className="space-y-1">
            {order.expectedSeals.map((s) => {
              const ok = order.verifiedSeals.some((v) => v.position === s.position);
              return (
                <div
                  key={s.position}
                  className={`flex items-center justify-between rounded border px-3 py-2 ${ok ? "border-success/40 bg-success/10" : "border-panel-border bg-panel-elev"}`}
                >
                  <div className="font-mono text-sm">
                    {ok
                      ? order.verifiedSeals.find((v) => v.position === s.position)?.code
                      : "Aguardando leitura"}
                  </div>
                  {ok ? (
                    <Check size={16} className="text-success" />
                  ) : (
                    <span className="text-xs text-muted-foreground">Pendente</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
