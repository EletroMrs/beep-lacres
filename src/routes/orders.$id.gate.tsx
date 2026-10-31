import { formatDateTime } from "@/lib/dates";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, ScanLine, Check, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { SealScanner } from "@/components/SealScanner";
import { StatusBadge } from "@/components/StatusBadge";
import { getOrder, saveDriver, verifyGateSeal, finalizeOrder } from "@/services/api";
import { type Order } from "@/types/domain";
import { useProfile } from "@/context/ProfileContext";
export const Route = createFileRoute("/orders/$id/gate")({
  head: () => ({ meta: [{ title: "Motorista e portaria — Controle de Lacres" }] }),
  component: GatePage,
});
function GatePage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const { profile, userName } = useProfile();
  const [driverName, setDriverName] = useState("");
  const [document, setDocument] = useState("");
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const next = await getOrder(id);
      setOrder(next);
      setDriverName(next.driver?.name || "");
      setDocument(next.driver?.document || "");
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar ordem");
    }
  }, [id]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  if (!order)
    return (
      <AppShell>
        <div className="notice">{error || "Carregando revisão…"}</div>
      </AppShell>
    );
  const allowed = ["admin", "portaria"].includes(profile) && order.status === "aguardando_portaria";
  const done = order.gateChecks.length >= 3;
  async function scan(code: string) {
    try {
      const updated = await verifyGateSeal(id, code);
      setOrder(updated);
      if (updated.gateChecks.length >= 3) {
        toast.success("Os 3 lacres da portaria foram conferidos! Saída liberada.");
      } else {
        toast.success("Lacre conferido na portaria");
      }
      await refresh();
    } catch (e) {
      await refresh();
      throw e;
    }
  }
  async function finish() {
    setBusy(true);
    try {
      await finalizeOrder(id);
      toast.success("Revisão concluída. Saída liberada.");
      nav({ to: "/orders/$id/report", params: { id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">ÚLTIMA CONFERÊNCIA</span>
          <h1 className="mt-2 font-semibold">Motorista e portaria</h1>
          <p className="page-description">
            {order.code} · {order.placa} · {order.destino}
          </p>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <form
        className="panel mb-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          try {
            setOrder(
              await saveDriver(id, { name: driverName, document }, { name: userName, profile }),
            );
            toast.success("Dados do motorista salvos");
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Erro");
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2 className="font-medium mb-4">Dados do motorista</h2>
        <div className="grid gap-4 md:grid-cols-[2fr_1fr_auto] items-end">
          <label className="field-label">
            Nome completo
            <input
              required
              disabled={!allowed || busy}
              className="form-input mt-2"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
            />
          </label>
          <label className="field-label">
            RG
            <input
              required
              disabled={!allowed || busy}
              className="form-input mt-2"
              value={document}
              onChange={(e) => setDocument(e.target.value)}
            />
          </label>
          <button disabled={!allowed || busy} className="primary-button">
            {busy ? "Salvando…" : "Salvar motorista"}
          </button>
        </div>
        {order.driver?.recordedAt && (
          <p className="text-xs text-muted-foreground mt-3">
            Registrado por {order.driver.recordedBy} · {formatDateTime(order.driver.recordedAt)}
          </p>
        )}
      </form>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel">
          <span className="section-icon">
            <ScanLine size={24} />
          </span>
          <h2 className="mt-5 text-lg font-medium">Confira antes da saída</h2>
          <p className="page-description mb-6">
            Bipe quaisquer três lacres na portaria, em qualquer ordem. Ao bipar 3 lacres, a saída
            estará pronta para liberação.
          </p>
          <div className="flex items-center justify-between text-sm mb-3">
            <span className="text-muted-foreground">Lacres revisados na portaria</span>
            <span className="font-mono text-brand">{Math.min(order.gateChecks.length, 3)} / 3</span>
          </div>
          <div className="h-1.5 rounded-full bg-panel-elev mb-6 overflow-hidden">
            <div
              className="h-full bg-brand rounded-full transition-all"
              style={{ width: `${Math.min((order.gateChecks.length / 3) * 100, 100)}%` }}
            />
          </div>
          {order.status.startsWith("bloqueado") ? (
            <div role="alert" className="notice text-danger">
              Ordem bloqueada: {order.blockReason}. Acione o administrador.
            </div>
          ) : !allowed ? (
            <div className="notice">
              {order.status === "finalizado"
                ? "Revisão já concluída."
                : "Esta conferência deve ser realizada pela portaria ou por um administrador, após o registro do motorista."}
            </div>
          ) : !order.driver ? (
            <div className="notice">
              Salve o nome e o RG do motorista para iniciar a conferência final.
            </div>
          ) : done ? (
            <div className="notice text-success">
              Os três lacres da portaria foram conferidos. Saída pronta para liberação.
            </div>
          ) : (
            <SealScanner onScan={scan} placeholder="Bipe qualquer lacre na portaria" />
          )}
        </section>
        <section className="panel">
          <h2 className="font-medium">Verificação da saída</h2>
          <p className="page-description mb-6">
            Cada leitura é registrada com responsável e horário.
          </p>
          <div className="space-y-3">
            {[0, 1, 2].map((index) => {
              const check = order.gateChecks[index];
              return (
                <div
                  key={index}
                  className={`flex items-center gap-3 rounded-xl border p-4 ${check ? "border-success/30 bg-success/5" : "border-panel-border bg-panel-elev/40"}`}
                >
                  <span className={`section-icon ${check ? "text-success" : ""}`}>
                    {check ? <Check size={19} /> : <ShieldCheck size={19} />}
                  </span>
                  <div>
                    <strong className="text-sm font-medium">Leitura {index + 1}</strong>
                    <p className="text-xs text-muted-foreground mt-1">
                      {check
                        ? `${check.code} · ${check.checkedBy} · ${formatDateTime(check.checkedAt)}`
                        : "Aguardando leitura física"}
                    </p>
                  </div>
                  {check && <span className="ml-auto text-xs text-success">Conferido</span>}
                </div>
              );
            })}
          </div>
          <button
            disabled={!allowed || !done || !order.driver || busy}
            onClick={() => void finish()}
            className="primary-button mt-6 w-full"
          >
            {busy ? "Finalizando…" : "Liberar saída e finalizar ordem"}
            <ArrowRight size={17} />
          </button>
        </section>
      </div>
    </AppShell>
  );
}
