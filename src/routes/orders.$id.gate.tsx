import { computeOrderTiming, formatDateTime, formatRG } from "@/lib/dates";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  ScanLine,
  Check,
  ArrowRight,
  CheckCircle2,
  Printer,
  Clock,
  Truck,
  X,
} from "lucide-react";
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
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await getOrder(id);
      setOrder(next);
      setDriverName(next.driver?.name || "");
      setDocument(formatRG(next.driver?.document || ""));
      setError("");
      return next;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar ordem");
      return null;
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
  const gateCount = order.gateChecks?.length ?? 0;
  const done = gateCount >= 3;

  async function scan(code: string) {
    try {
      const updated = await verifyGateSeal(id, code);
      const refreshed = updated?.gateChecks ? updated : await refresh();
      if (refreshed) setOrder(refreshed);
      const count = refreshed?.gateChecks?.length ?? 0;
      if (count >= 3) {
        toast.success("Os 3 lacres da portaria foram conferidos! Saída pronta para liberação.");
      } else {
        toast.success(`Lacre conferido na portaria (${count}/3)`);
      }
    } catch (e) {
      await refresh();
      throw e;
    }
  }

  async function finish() {
    setBusy(true);
    try {
      const finalized = await finalizeOrder(id);
      setOrder(finalized);
      setCompletedOrder(finalized);
      toast.success("Revisão concluída! Saída liberada.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao finalizar ordem");
    } finally {
      setBusy(false);
    }
  }

  function goToReport() {
    setCompletedOrder(null);
    void nav({ to: "/orders/$id/report", params: { id } });
  }

  const completedTiming = completedOrder ? computeOrderTiming(completedOrder) : null;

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
          const formattedDoc = formatRG(document);
          if (formattedDoc.replace(/[^0-9X]/g, "").length < 7) {
            toast.error("Informe um número de RG válido no formato 00.000.000-0.");
            return;
          }
          setBusy(true);
          try {
            const saved = await saveDriver(
              id,
              { name: driverName.trim(), document: formattedDoc },
              { name: userName, profile },
            );
            setOrder(saved);
            setDocument(formatRG(saved.driver?.document || formattedDoc));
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
              placeholder="Nome completo do motorista"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
            />
          </label>
          <label className="field-label">
            RG
            <input
              required
              disabled={!allowed || busy}
              maxLength={12}
              placeholder="00.000.000-0"
              className="form-input mt-2 font-mono"
              value={document}
              onChange={(e) => setDocument(formatRG(e.target.value))}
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
            <span className="font-mono text-brand">{Math.min(gateCount, 3)} / 3</span>
          </div>
          <div className="h-1.5 rounded-full bg-panel-elev mb-6 overflow-hidden">
            <div
              className="h-full bg-brand rounded-full transition-all"
              style={{ width: `${Math.min((gateCount / 3) * 100, 100)}%` }}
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
              const check = order.gateChecks?.[index];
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

      {/* =====================================================================
          POPUP DE CONCLUSÃO COM FUNDO DESFOCADO AO FINALIZAR A OPERAÇÃO
          ===================================================================== */}
      {completedOrder && (
        <div className="modal-backdrop backdrop-blur-md">
          <div className="modal-card max-w-lg text-center relative">
            <button
              type="button"
              aria-label="Fechar e abrir rastreabilidade"
              onClick={goToReport}
              className="login-close-btn absolute top-4 right-4"
            >
              <X size={18} />
            </button>

            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-success/15 text-success border border-success/30 shadow-sm">
              <CheckCircle2 size={36} />
            </div>

            <span className="eyebrow !text-success mt-4 block">
              OPERAÇÃO FINALIZADA COM SUCESSO
            </span>
            <h2 className="text-2xl font-bold mt-1 text-foreground">
              Ordem {completedOrder.code} concluída!
            </h2>
            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
              A operação da ordem <strong className="text-foreground">{completedOrder.code}</strong>{" "}
              foi finalizada com sucesso e todas as etapas foram validadas. O motorista{" "}
              <strong className="text-foreground">
                {completedOrder.driver?.name || driverName}
              </strong>{" "}
              já pode ser liberado para saída com a carreta{" "}
              <strong className="text-foreground font-mono">{completedOrder.placa}</strong>.
            </p>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 text-left">
              <div className="rounded-xl border border-panel-border bg-panel-elev p-3.5">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Truck size={14} className="text-brand" />
                  <span>Motorista liberado</span>
                </div>
                <strong className="mt-1 block text-sm text-foreground truncate">
                  {completedOrder.driver?.name || driverName}
                </strong>
                <span className="text-xs font-mono text-muted-foreground">
                  RG: {formatRG(completedOrder.driver?.document || document)}
                </span>
              </div>

              <div className="rounded-xl border border-panel-border bg-panel-elev p-3.5">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Clock size={14} className="text-brand" />
                  <span>Tempo total da operação</span>
                </div>
                <strong className="mt-1 block text-sm font-mono text-brand">
                  {completedTiming?.effectiveFormatted || "—"}
                </strong>
                <span className="text-xs text-muted-foreground">
                  {completedTiming && completedTiming.pausedMs > 0
                    ? `Pausas: ${completedTiming.pausedFormatted}`
                    : "Do início ao fim sem pausas"}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
              <button type="button" onClick={goToReport} className="primary-button w-full py-3">
                <Printer size={17} />
                <span>Abrir Rastreabilidade e Imprimir Relatório</span>
                <ArrowRight size={17} />
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
