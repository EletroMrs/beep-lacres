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
  head: () => ({ meta: [{ title: "Motorista e portaria — Seal Control" }] }),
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

  const allowed =
    ["admin", "lideranca", "portaria"].includes(profile) && order.status === "aguardando_portaria";
  const gateCount = order.gateChecks?.length ?? 0;
  const done = gateCount >= 3;

  const hasValidDriverDraft =
    driverName.trim().length >= 2 && formatRG(document).replace(/[^0-9X]/g, "").length >= 7;

  async function persistDriverIfNeeded(currentOrder: Order): Promise<Order> {
    const formattedDoc = formatRG(document);
    if (
      driverName.trim().length >= 2 &&
      formattedDoc.replace(/[^0-9X]/g, "").length >= 7 &&
      (currentOrder.driver?.name !== driverName.trim() ||
        formatRG(currentOrder.driver?.document || "") !== formattedDoc)
    ) {
      const saved = await saveDriver(
        id,
        { name: driverName.trim(), document: formattedDoc },
        { name: userName, profile },
      );
      setOrder(saved);
      setDocument(formatRG(saved.driver?.document || formattedDoc));
      return saved;
    }
    return currentOrder;
  }

  async function scan(code: string) {
    try {
      const updated = await verifyGateSeal(id, code);
      const refreshed = updated?.gateChecks ? updated : await refresh();
      if (refreshed) setOrder(refreshed);
      const count = refreshed?.gateChecks?.length ?? 0;
      if (count >= 3) {
        const latestOrder = refreshed ? await persistDriverIfNeeded(refreshed) : null;
        if (latestOrder?.driver?.name && latestOrder?.driver?.document) {
          const finalized = await finalizeOrder(id);
          setOrder(finalized);
          setCompletedOrder(finalized);
          toast.success("3º lacre conferido! Saída liberada e ordem finalizada automaticamente.");
        } else {
          toast.success(
            "Os 3 lacres da portaria foram conferidos! Informe o motorista para liberar a saída.",
          );
        }
      } else {
        toast.success(`Lacre ${count}/3 conferido — pode bipar o próximo`);
      }
    } catch (e) {
      await refresh();
      throw e;
    }
  }

  async function finish() {
    if (!order) return;
    setBusy(true);
    try {
      const withDriver = await persistDriverIfNeeded(order);
      if (!withDriver.driver?.name || !withDriver.driver?.document) {
        toast.error("Informe o nome e o RG do motorista para liberar a saída.");
        return;
      }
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
            if ((saved.gateChecks?.length ?? 0) >= 3) {
              const finalized = await finalizeOrder(id);
              setOrder(finalized);
              setCompletedOrder(finalized);
              toast.success("Motorista salvo e saída liberada!");
            } else {
              toast.success("Dados do motorista salvos — leitor pronto para bipar os 3 lacres");
            }
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Erro");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="font-medium">Dados do motorista</h2>
          <span className="text-xs text-muted-foreground">
            Você pode bipar os 3 lacres no caminhão antes ou depois de preencher o motorista
          </span>
        </div>
        <div className="grid gap-4 md:grid-cols-[2fr_1fr_auto] items-end">
          <label className="field-label">
            Nome completo
            <input
              required
              disabled={!allowed || busy}
              autoFocus={false}
              className="form-input mt-2"
              placeholder="Nome completo do motorista"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              onBlur={() => {
                if (allowed && !busy && hasValidDriverDraft) {
                  void persistDriverIfNeeded(order).catch(() => {});
                }
              }}
            />
          </label>
          <label className="field-label">
            RG
            <input
              required
              disabled={!allowed || busy}
              autoFocus={false}
              maxLength={12}
              placeholder="00.000.000-0"
              className="form-input mt-2 font-mono"
              value={document}
              onChange={(e) => setDocument(formatRG(e.target.value))}
              onBlur={() => {
                if (allowed && !busy && hasValidDriverDraft) {
                  void persistDriverIfNeeded(order).catch(() => {});
                }
              }}
            />
          </label>
          <button disabled={!allowed || busy} className="primary-button">
            {busy ? "Salvando…" : done ? "Salvar e liberar saída" : "Salvar motorista"}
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
          <h2 className="mt-5 text-lg font-medium">Leitura contínua na portaria</h2>
          <p className="page-description mb-6">
            Leitor liberado: basta ir até o caminhão e bipar os 3 lacres seguidos sem precisar
            clicar na tela ou confirmar cada leitura.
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
              Ordem bloqueada: {order.blockReason}. Acione a supervisão ou o administrador.
            </div>
          ) : !allowed ? (
            <div className="notice">
              {order.status === "finalizado"
                ? "Revisão já concluída."
                : "Esta conferência deve ser realizada pela portaria, liderança ou administrador."}
            </div>
          ) : done ? (
            <div className="notice text-success">
              Os três lacres da portaria foram conferidos. Saída pronta para liberação.
            </div>
          ) : (
            <SealScanner
              onScan={scan}
              autoFocus
              confirmBeforeSave={false}
              placeholder={`Bipe o ${gateCount + 1}º lacre diretamente (sem confirmação)`}
            />
          )}
        </section>

        <section className="panel">
          <h2 className="font-medium">Verificação da saída</h2>
          <p className="page-description mb-6">
            Cada bip preenche automaticamente a próxima leitura e já prepara o leitor para o próximo
            lacre.
          </p>
          <div className="space-y-3">
            {[0, 1, 2].map((index) => {
              const check = order.gateChecks?.[index];
              const isNext = !check && index === gateCount && allowed;
              return (
                <div
                  key={index}
                  className={`flex items-center gap-3 rounded-xl border p-4 transition-all ${
                    check
                      ? "border-success/30 bg-success/5"
                      : isNext
                        ? "border-brand/50 bg-brand/5 ring-2 ring-brand/15"
                        : "border-panel-border bg-panel-elev/40"
                  }`}
                >
                  <span
                    className={`section-icon ${check ? "text-success" : isNext ? "text-brand" : ""}`}
                  >
                    {check ? <Check size={19} /> : <ShieldCheck size={19} />}
                  </span>
                  <div>
                    <strong className="text-sm font-medium">Leitura {index + 1}</strong>
                    <p className="text-xs text-muted-foreground mt-1">
                      {check
                        ? `${check.code} · ${check.checkedBy} · ${formatDateTime(check.checkedAt)}`
                        : isNext
                          ? "Pronto para bipar agora…"
                          : "Aguardando leitura física"}
                    </p>
                  </div>
                  {check ? (
                    <span className="ml-auto text-xs font-semibold text-success">Conferido</span>
                  ) : isNext ? (
                    <span className="ml-auto text-xs font-semibold text-brand">Bipe agora</span>
                  ) : null}
                </div>
              );
            })}
          </div>
          <button
            disabled={!allowed || !done || (!order.driver && !hasValidDriverDraft) || busy}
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
