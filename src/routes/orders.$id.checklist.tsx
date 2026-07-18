import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { answerChecklist, approveChecklistException, finalizeChecklist, getOrder } from "@/services/api";
import type { ChecklistAnswer, Order } from "@/types/domain";
import { DEFAULT_CHECKLIST } from "@/config/status";
import { useActor } from "@/context/ProfileContext";
import { ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/orders/$id/checklist")({
  head: () => ({ meta: [{ title: "Checklist da Carreta" }] }),
  component: ChecklistPage,
});

function ChecklistPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const actor = useActor();
  const [order, setOrder] = useState<Order | null>(null);
  const [extras, setExtras] = useState({ inmetroInspection: "", inmetroDate: "", inmetroNext: "", hygieneCertDate: "", hygieneCertValidity: "" });

  const refresh = () => getOrder(id).then((o) => { if (o) { setOrder(o); if (o.checklist) setExtras({ inmetroInspection: o.checklist.inmetroInspection ?? "", inmetroDate: o.checklist.inmetroDate ?? "", inmetroNext: o.checklist.inmetroNext ?? "", hygieneCertDate: o.checklist.hygieneCertDate ?? "", hygieneCertValidity: o.checklist.hygieneCertValidity ?? "" }); } });
  useEffect(() => { void refresh(); }, [id]);
  if (!order) return <AppShell><div>Carregando...</div></AppShell>;

  async function answer(itemId: string, ans: ChecklistAnswer, obs?: string) {
    try {
      await answerChecklist(id, itemId, ans, obs, actor);
      await refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }

  async function approveEx(itemId: string) {
    try {
      await approveChecklistException(id, itemId, actor);
      toast.success("Exceção aprovada");
      await refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }

  async function finalize() {
    try {
      await finalizeChecklist(id, extras, actor);
      toast.success("Checklist aprovado");
      nav({ to: "/orders/$id/bottom", params: { id } });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }

  const inputCls = "rounded-md border border-panel-border bg-background px-3 py-2.5 text-sm focus:border-brand focus:outline-none";

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-panel-border pb-4">
        <div>
          <div className="font-mono text-sm text-brand">{order.code}</div>
          <h1 className="text-2xl font-bold tracking-tight">Checklist da carreta</h1>
        </div>
        <div className="self-start sm:self-auto">
          <StatusBadge status={order.status} />
        </div>
      </div>

      {order.status === "bloqueado_checklist" && (
        <div className="mb-4 flex items-center gap-2 rounded-md border border-danger bg-danger/10 p-3 text-danger">
          <ShieldAlert size={18} /> {order.blockReason}. Somente a liderança pode aprovar a exceção.
        </div>
      )}

      <div className="rounded-lg border border-panel-border bg-panel p-4">
        <div className="space-y-2">
          {DEFAULT_CHECKLIST.map((item, idx) => {
            const resp = order.checklist.responses.find((r) => r.itemId === item.id);
            const isNo = resp?.answer === "nao" && !resp.exceptionApprovedBy;
            return (
              <div key={item.id} className={`rounded border p-3.5 ${isNo ? "border-danger bg-danger/5" : "border-panel-border bg-panel-elev"}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2 flex-1">
                    <span className="text-xs text-muted-foreground mt-0.5">{idx + 1}.</span>
                    <span className="text-sm font-medium">{item.label}</span>
                  </div>
                  <div className="flex gap-1.5 self-end sm:self-auto">
                    {(["sim", "nao", ...(item.allowNA ? ["na"] : [])] as ChecklistAnswer[]).map((a) => (
                      <button
                        key={a}
                        onClick={() => {
                          if (a === "nao") {
                            const obs = prompt("Descreva a observação para resposta 'Não':");
                            if (obs) void answer(item.id, "nao", obs);
                          } else void answer(item.id, a);
                        }}
                        className={`rounded px-4 py-2 text-xs font-semibold transition active:scale-95 ${
                          resp?.answer === a
                            ? a === "sim" ? "bg-success text-background" : a === "nao" ? "bg-danger text-white" : "bg-warn text-background"
                            : "bg-panel text-muted-foreground hover:bg-brand/20"
                        }`}
                      >
                        {a === "sim" ? "Sim" : a === "nao" ? "Não" : "N/A"}
                      </button>
                    ))}
                  </div>
                </div>
                {resp?.observation && <div className="mt-1 text-xs text-muted-foreground">Obs.: {resp.observation}</div>}
                {isNo && (actor.profile === "lideranca" || actor.profile === "admin") && (
                  <button onClick={() => approveEx(item.id)} className="mt-2 rounded bg-warn px-3 py-1 text-xs font-medium text-background">
                    Aprovar exceção (liderança)
                  </button>
                )}
                {resp?.exceptionApprovedBy && (
                  <div className="mt-1 text-xs text-warn">Exceção aprovada por {resp.exceptionApprovedBy}</div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-panel-border pt-4 md:grid-cols-3">
          <label className="text-xs">Nº Inspeção Inmetro
            <input className={inputCls + " mt-1 w-full"} value={extras.inmetroInspection} onChange={(e) => setExtras({ ...extras, inmetroInspection: e.target.value })} />
          </label>
          <label className="text-xs">Data da inspeção
            <input type="date" className={inputCls + " mt-1 w-full"} value={extras.inmetroDate} onChange={(e) => setExtras({ ...extras, inmetroDate: e.target.value })} />
          </label>
          <label className="text-xs">Próxima inspeção
            <input type="date" className={inputCls + " mt-1 w-full"} value={extras.inmetroNext} onChange={(e) => setExtras({ ...extras, inmetroNext: e.target.value })} />
          </label>
          <label className="text-xs">Data cert. higienização
            <input type="date" className={inputCls + " mt-1 w-full"} value={extras.hygieneCertDate} onChange={(e) => setExtras({ ...extras, hygieneCertDate: e.target.value })} />
          </label>
          <label className="text-xs">Validade cert. higienização
            <input type="date" className={inputCls + " mt-1 w-full"} value={extras.hygieneCertValidity} onChange={(e) => setExtras({ ...extras, hygieneCertValidity: e.target.value })} />
          </label>
        </div>

        <button
          onClick={finalize}
          className="mt-4 w-full rounded-md bg-success px-4 py-3 font-medium text-background hover:bg-success/90 disabled:opacity-40"
          disabled={order.status === "bloqueado_checklist"}
        >
          Aprovar checklist e prosseguir para lacres inferiores
        </button>
      </div>
    </AppShell>
  );
}
