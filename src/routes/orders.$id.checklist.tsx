import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ShieldAlert,
  CalendarCheck,
  AlertTriangle,
  LockKeyhole,
  CheckCircle2,
  X,
  UserCheck,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { DateInput } from "@/components/DateInput";
import {
  answerChecklist,
  unblock,
  finalizeChecklist,
  getOrder,
  saveHygieneDate,
} from "@/services/api";
import { addCalendarMonths, formatDate, hygieneState, todayISO } from "@/lib/dates";
import type { ChecklistAnswer, Order } from "@/types/domain";
import { DEFAULT_CHECKLIST } from "@/config/status";
import { useActor, useProfile } from "@/context/ProfileContext";

export const Route = createFileRoute("/orders/$id/checklist")({
  head: () => ({ meta: [{ title: "Checklist da carreta" }] }),
  component: ChecklistPage,
});

const emptyExtras = {
  hygieneCertNumber: "",
  inmetroInspection: "",
  inmetroDate: "",
  inmetroNext: "",
  hygieneCertDate: "",
  hygieneCertValidity: "",
};

function ChecklistPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const actor = useActor();
  const { openLogin } = useProfile();

  const [order, setOrder] = useState<Order | null>(null);
  const [extras, setExtras] = useState(emptyExtras);
  const [busy, setBusy] = useState(false);
  const [certificateBusy, setCertificateBusy] = useState(false);
  const [error, setError] = useState("");

  // Modal padronizado para resposta "Não"
  const [naoModal, setNaoModal] = useState<{
    itemId: string;
    index: number;
    label: string;
    observation: string;
  } | null>(null);

  // Modal padronizado para Desbloqueio com Ressalva (Liderança / Administrador)
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockReason, setUnlockReason] = useState("");
  const [unlockBusy, setUnlockBusy] = useState(false);

  const hydrated = useRef("");

  const refresh = useCallback(async () => {
    const o = await getOrder(id);
    setOrder(o);
    if (hydrated.current !== id) {
      hydrated.current = id;
      setExtras({
        ...emptyExtras,
        ...Object.fromEntries(
          Object.keys(emptyExtras).map((key) => [
            key,
            o.checklist[key as keyof typeof emptyExtras] || "",
          ]),
        ),
        hygieneCertNumber: o.checklist.hygieneCertNumber || o.checklist.inmetroInspection || "",
      });
    }
    return o;
  }, [id]);

  useEffect(() => {
    void refresh().catch((e) => setError(e.message));
  }, [refresh]);

  if (!order)
    return (
      <AppShell>
        <div className="notice">{error || "Carregando checklist…"}</div>
      </AppShell>
    );

  const canUnblock = ["admin", "lideranca"].includes(actor.profile);
  const isBlocked =
    order.status === "bloqueado_checklist" || order.status === "bloqueado_divergencia";
  const allowed =
    !["finalizado", "cancelado"].includes(order.status) &&
    (canUnblock ||
      (["aguardando_checklist", "bloqueado_checklist"].includes(order.status) &&
        ["admin", "lideranca", "operador"].includes(actor.profile)));
  const hygieneApprovedException = Boolean(order.checklist.hygieneExceptionApproved);
  const state = hygieneApprovedException ? "valid" : hygieneState(extras.hygieneCertDate);
  const due = addCalendarMonths(extras.hygieneCertDate);

  async function answer(itemId: string, ans: ChecklistAnswer, observation?: string) {
    try {
      setOrder(await answerChecklist(id, itemId, ans, observation, actor));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar item do checklist");
      await refresh();
    }
  }

  async function confirmNaoModal(e: React.FormEvent) {
    e.preventDefault();
    if (!naoModal) return;
    const note = naoModal.observation.trim();
    if (note.length < 3) {
      toast.error("Informe uma observação descrevendo o motivo da resposta 'Não'.");
      return;
    }
    const targetItem = naoModal.itemId;
    setNaoModal(null);
    await answer(targetItem, "nao", note);
    toast.info("Observação registrada. Continue preenchendo os demais itens do checklist.");
  }

  async function certificate(date: string) {
    if (!allowed || certificateBusy) return;
    setCertificateBusy(true);
    try {
      const result = await saveHygieneDate(id, date);
      setOrder(result);
      setExtras((current) => ({
        ...current,
        hygieneCertDate: date,
        hygieneCertValidity: result.checklist.hygieneCertValidity || addCalendarMonths(date),
      }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
      await refresh();
    } finally {
      setCertificateBusy(false);
    }
  }

  async function handleUnlockWithReservation(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = unlockReason.trim();
    if (trimmed.length < 3) {
      toast.error("Informe a observação/ressalva para desbloquear o checklist.");
      return;
    }
    setUnlockBusy(true);
    try {
      const updated = await unblock(id, "aguardando_lacres_inferiores", trimmed, actor);
      setOrder(updated);
      setUnlockModalOpen(false);
      setUnlockReason("");
      if (updated.status === "aguardando_lacres_inferiores") {
        toast.success("Checklist aprovado com ressalva! Avançando para lacres inferiores.");
        await nav({ to: "/orders/$id/bottom", params: { id } });
      } else if (updated.status === "aguardando_conferencia_inicial") {
        toast.success("Ordem desbloqueada com ressalva! Retornando para conferência inicial.");
        await nav({ to: "/orders/$id/verify", params: { id } });
      } else {
        toast.success("Ordem desbloqueada com ressalva! Checklist liberado.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao desbloquear checklist");
    } finally {
      setUnlockBusy(false);
    }
  }

  async function finalize() {
    if (busy || certificateBusy) return;
    if (state !== "valid")
      return toast.error("Informe uma data válida de higienização, com menos de três meses.");
    setBusy(true);
    try {
      const updated = await finalizeChecklist(id, { ...extras, hygieneCertValidity: due }, actor);
      setOrder(updated);
      toast.success("Checklist aprovado");
      await nav({ to: "/orders/$id/bottom", params: { id } });
    } catch (e) {
      const refreshed = await refresh();
      if (refreshed.status === "bloqueado_checklist") {
        toast.warning(
          "Checklist enviado com apontamento 'Não'. A ordem foi bloqueada e aguarda liberação com ressalva da Liderança ou Administrador.",
        );
      } else {
        toast.error(e instanceof Error ? e.message : "Erro ao finalizar checklist");
      }
    } finally {
      setBusy(false);
    }
  }

  // Todos os itens foram respondidos (independente de Sim, Não ou N/A)
  const allAnswered = DEFAULT_CHECKLIST.every((item) =>
    order.checklist.responses.some((r) => r.itemId === item.id),
  );

  // Itens respondidos com "Não" ainda sem aprovação com ressalva
  const unapprovedNegativeItems = DEFAULT_CHECKLIST.filter((item) =>
    order.checklist.responses.some(
      (r) => r.itemId === item.id && r.answer === "nao" && !r.exceptionApprovedBy,
    ),
  );

  const hasUnapprovedNegative = unapprovedNegativeItems.length > 0;

  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">INSPEÇÃO DA CARRETA</span>
          <h1 className="mt-2 font-semibold">Checklist da carreta</h1>
          <p className="page-description">
            {order.code} · {order.placa}
          </p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      {isBlocked && (
        <div className="block-notice mb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert size={22} className="shrink-0 mt-0.5" />
            <div>
              <strong className="text-sm block">
                Ordem bloqueada — aguardando liberação da Supervisão
              </strong>
              <p className="text-xs mt-1">
                {order.blockReason || "Bloqueio por divergência ou apontamento no checklist"}. Um
                usuário de nível <strong>Liderança / Supervisão</strong> ou{" "}
                <strong>Administrador</strong> pode revisar o checklist abaixo, registrar a ressalva
                e desbloquear imediatamente.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {canUnblock ? (
              <button
                type="button"
                onClick={() => setUnlockModalOpen(true)}
                className="primary-button !py-2 !px-4 text-xs"
              >
                <LockKeyhole size={15} />
                <span>Desbloquear com ressalva</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openLogin(`/orders/${id}/checklist`)}
                className="primary-button !py-2 !px-3.5 text-xs"
              >
                <UserCheck size={15} />
                <span>Entrar como Supervisão / Liderança para desbloquear</span>
              </button>
            )}
          </div>
        </div>
      )}

      <section className="panel mb-5">
        <div className="flex items-center gap-3 mb-5">
          <span className="section-icon">
            <CalendarCheck size={23} />
          </span>
          <div>
            <h2 className="font-medium">Inspeção e higienização</h2>
            <p className="page-description">
              Datas no formato DD/MM/YYYY. O certificado vale por três meses de calendário.
            </p>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <label className="field-label">
            Nº do certificado de higienização
            <input
              className="form-input mt-2"
              disabled={!allowed || busy}
              placeholder="Informe o nº do certificado"
              value={extras.hygieneCertNumber}
              onChange={(e) =>
                setExtras({
                  ...extras,
                  hygieneCertNumber: e.target.value,
                  inmetroInspection: e.target.value,
                })
              }
            />
          </label>
          <label className="field-label">
            Data da inspeção
            <DateInput
              className="form-input mt-2"
              disabled={!allowed || busy}
              value={extras.inmetroDate}
              onChange={(value) => setExtras({ ...extras, inmetroDate: value })}
            />
          </label>
          <label className="field-label">
            Próxima inspeção
            <DateInput
              className="form-input mt-2"
              disabled={!allowed || busy}
              value={extras.inmetroNext}
              onChange={(value) => setExtras({ ...extras, inmetroNext: value })}
            />
          </label>
          <label className="field-label">
            Data do certificado de higienização
            <DateInput
              required
              max={todayISO()}
              className="form-input mt-2"
              disabled={!allowed || busy || certificateBusy}
              value={extras.hygieneCertDate}
              onChange={(value) =>
                setExtras((current) => ({
                  ...current,
                  hygieneCertDate: value,
                  hygieneCertValidity: addCalendarMonths(value),
                }))
              }
              onComplete={(date) => void certificate(date)}
            />
          </label>
          <label className="field-label">
            Próxima higienização
            <DateInput className="form-input mt-2" readOnly value={due} />
            <span className="mt-2 block text-[11px] text-muted-foreground">
              Calculada automaticamente: última higienização + 3 meses.
            </span>
          </label>
          <div className="self-center text-sm">
            {certificateBusy ? (
              <span className="text-brand">Validando certificado…</span>
            ) : state === "expired" ? (
              <p role="alert" className="text-danger">
                Certificado vencido em {formatDate(due)}. A ordem deve ser revisada pelo
                administrador.
              </p>
            ) : state === "valid" ? (
              <p className="text-success">
                Certificado dentro do prazo. Próxima higienização: {formatDate(due)}.
              </p>
            ) : (
              <p className="text-muted-foreground">
                Informe a última higienização para calcular o vencimento.
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="font-medium">Condições de carregamento</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Responda todos os itens abaixo. Caso algum item receba &ldquo;Não&rdquo;, registre a
              observação e continue o preenchimento até o final para solicitar a aprovação.
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-muted-foreground">
            Respondidos: {order.checklist.responses.length}/{DEFAULT_CHECKLIST.length}
          </span>
        </div>

        <div className="space-y-3">
          {DEFAULT_CHECKLIST.map((item, index) => {
            const response = order.checklist.responses.find((r) => r.itemId === item.id);
            const negative = response?.answer === "nao" && !response.exceptionApprovedBy;
            const approvedWithReservation =
              response?.answer === "nao" && !!response.exceptionApprovedBy;
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 transition-colors ${
                  negative
                    ? "border-danger/60 bg-danger/5"
                    : approvedWithReservation
                      ? "border-warn/60 bg-warn/5"
                      : "border-panel-border bg-panel-elev/40"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-medium">
                    <span className="text-muted-foreground mr-2 font-mono">{index + 1}.</span>
                    {item.label}
                  </p>
                  <div className="flex gap-2">
                    {(["sim", "nao", ...(item.allowNA ? ["na"] : [])] as ChecklistAnswer[]).map(
                      (value) => (
                        <button
                          key={value}
                          type="button"
                          disabled={!allowed || busy || certificateBusy}
                          className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                            response?.answer === value
                              ? value === "sim"
                                ? "bg-success text-white shadow-sm"
                                : value === "nao"
                                  ? "bg-danger text-white shadow-sm"
                                  : "bg-warn text-white shadow-sm"
                              : "bg-panel border border-panel-border text-muted-foreground hover:text-foreground"
                          }`}
                          onClick={() => {
                            if (value === "nao") {
                              setNaoModal({
                                itemId: item.id,
                                index: index + 1,
                                label: item.label,
                                observation:
                                  response?.answer === "nao" ? response.observation || "" : "",
                              });
                            } else {
                              void answer(item.id, value);
                            }
                          }}
                        >
                          {value === "sim" ? "Sim" : value === "nao" ? "Não" : "N/A"}
                        </button>
                      ),
                    )}
                  </div>
                </div>

                {response?.observation && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg bg-panel px-3 py-2 border border-panel-border text-xs">
                    <div>
                      <span className="font-semibold text-danger">Observação do operador: </span>
                      <span className="text-foreground">{response.observation}</span>
                    </div>
                    {allowed && response.answer === "nao" && (
                      <button
                        type="button"
                        onClick={() =>
                          setNaoModal({
                            itemId: item.id,
                            index: index + 1,
                            label: item.label,
                            observation: response.observation || "",
                          })
                        }
                        className="text-brand font-semibold hover:underline shrink-0"
                      >
                        Editar observação
                      </button>
                    )}
                  </div>
                )}

                {response?.exceptionApprovedBy && (
                  <p className="mt-2 text-xs font-medium text-warn">
                    Liberado com ressalva por <strong>{response.exceptionApprovedBy}</strong>
                    {response.exceptionReason ? ` — "${response.exceptionReason}"` : ""}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Aviso quando há itens "Não" pendentes e o operador vai solicitar aprovação */}
        {order.status === "aguardando_checklist" && hasUnapprovedNegative && (
          <div className="mt-5 rounded-xl border border-warn/40 bg-warn/10 p-4 flex items-start gap-3">
            <AlertTriangle size={20} className="text-warn shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <strong className="text-foreground block text-sm">
                Checklist com {unapprovedNegativeItems.length} item(ns) marcado(s) como
                &ldquo;Não&rdquo;
              </strong>
              <span className="text-muted-foreground">
                Conclua o preenchimento de todos os itens e clique no botão abaixo para solicitar a
                aprovação. A ordem ficará bloqueada para que a <strong>Liderança</strong> ou{" "}
                <strong>Administrador</strong> aprove com ressalva e avance para a próxima etapa.
              </span>
            </div>
          </div>
        )}

        {order.status === "aguardando_checklist" ? (
          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={!allowed || busy || certificateBusy || !allAnswered || state !== "valid"}
              onClick={() => void finalize()}
              className="primary-button flex-1"
            >
              {busy
                ? "Processando checklist…"
                : hasUnapprovedNegative
                  ? "Solicitar aprovação do checklist (bloquear para análise de ressalva)"
                  : "Aprovar checklist e prosseguir para lacres inferiores"}
            </button>
            {canUnblock && (hasUnapprovedNegative || state === "expired") && (
              <button
                type="button"
                disabled={busy || certificateBusy}
                onClick={() => setUnlockModalOpen(true)}
                className="secondary-button !border-brand !text-brand"
              >
                <LockKeyhole size={16} />
                <span>Desbloquear / Aprovar com ressalva</span>
              </button>
            )}
          </div>
        ) : isBlocked ? (
          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            {canUnblock ? (
              <button
                type="button"
                onClick={() => setUnlockModalOpen(true)}
                className="primary-button flex-1"
              >
                <LockKeyhole size={16} />
                <span>Desbloquear com ressalva e liberar etapa</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openLogin(`/orders/${id}/checklist`)}
                className="primary-button flex-1"
              >
                <UserCheck size={16} />
                <span>Entrar como Supervisão / Liderança para desbloquear</span>
              </button>
            )}
            {canUnblock && allAnswered && state === "valid" && !hasUnapprovedNegative && (
              <button
                type="button"
                disabled={busy || certificateBusy}
                onClick={() => void finalize()}
                className="secondary-button"
              >
                <CheckCircle2 size={16} />
                <span>Aprovar checklist e avançar</span>
              </button>
            )}
          </div>
        ) : null}
      </section>

      {/* =======================================================================
          MODAL PADRONIZADO 1: OBSERVAÇÃO PARA RESPOSTA "NÃO" NO CHECKLIST
          ======================================================================= */}
      {naoModal && (
        <div className="modal-backdrop">
          <form className="modal-card max-w-lg" onSubmit={(e) => void confirmNaoModal(e)}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="section-icon !w-10 !h-10 !rounded-xl bg-danger/10 text-danger">
                  <AlertTriangle size={20} />
                </span>
                <div>
                  <span className="eyebrow !text-danger">APONTAMENTO DE NÃO CONFORMIDADE</span>
                  <h2 className="text-lg font-bold mt-0.5">
                    Registrar observação — Resposta &ldquo;Não&rdquo;
                  </h2>
                </div>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setNaoModal(null)}
                className="login-close-btn"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-panel-border bg-panel-elev px-3.5 py-2.5 text-xs">
              <span className="font-mono font-bold text-brand mr-1.5">Item {naoModal.index}:</span>
              <strong className="text-foreground">{naoModal.label}</strong>
            </div>

            <label className="field-label mt-4">
              Observação do operador (obrigatória)
              <textarea
                required
                autoFocus
                minLength={3}
                rows={3}
                value={naoModal.observation}
                onChange={(e) => setNaoModal({ ...naoModal, observation: e.target.value })}
                placeholder="Descreva detalhadamente a condição verificada neste item…"
                className="form-input mt-2"
              />
            </label>

            <p className="mt-3 text-xs text-muted-foreground leading-relaxed">
              O checklist <strong>não será bloqueado agora</strong>. Você continuará preenchendo os
              demais itens e, ao solicitar a aprovação no final, a Liderança ou Administração fará a
              análise da ressalva.
            </p>

            <div className="mt-6 flex flex-wrap justify-end gap-2.5">
              <button type="button" onClick={() => setNaoModal(null)} className="secondary-button">
                Cancelar
              </button>
              <button type="submit" className="primary-button">
                <CheckCircle2 size={16} />
                <span>Salvar observação e continuar checklist</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =======================================================================
          MODAL PADRONIZADO 2: DESBLOQUEIO COM RESSALVA (LIDERANÇA / ADMIN)
          ======================================================================= */}
      {unlockModalOpen && (
        <div className="modal-backdrop">
          <form
            className="modal-card max-w-lg"
            onSubmit={(e) => void handleUnlockWithReservation(e)}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="section-icon !w-10 !h-10 !rounded-xl">
                  <LockKeyhole size={20} />
                </span>
                <div>
                  <span className="eyebrow">LIBERAÇÃO POR LIDERANÇA / ADMINISTRAÇÃO</span>
                  <h2 className="text-lg font-bold mt-0.5">Desbloquear checklist com ressalva</h2>
                </div>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setUnlockModalOpen(false)}
                className="login-close-btn"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-danger/30 bg-danger/5 p-3.5 space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-danger block">
                Apontamentos &ldquo;Não&rdquo; registrados pelo operador:
              </span>
              {DEFAULT_CHECKLIST.map((item, idx) => {
                const resp = order.checklist.responses.find(
                  (r) => r.itemId === item.id && r.answer === "nao",
                );
                if (!resp) return null;
                return (
                  <div key={item.id} className="text-xs text-foreground">
                    <strong>
                      {idx + 1}. {item.label}:
                    </strong>{" "}
                    <span className="text-muted-foreground">
                      {resp.observation || "Sem observação"}
                    </span>
                  </div>
                );
              })}
            </div>

            <label className="field-label mt-4">
              Observação / Ressalva para liberação ({actor.name})
              <textarea
                required
                autoFocus
                minLength={3}
                rows={4}
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="Descreva a ressalva ou tratativa adotada para autorizar o prosseguimento da ordem…"
                className="form-input mt-2"
              />
            </label>

            <p className="mt-3 text-xs text-muted-foreground leading-relaxed">
              Ao confirmar, o checklist será aprovado com ressalva e a ordem avançará
              automaticamente para a próxima etapa (<strong>Aplicação dos Lacres Inferiores</strong>
              ).
            </p>

            <div className="mt-6 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setUnlockModalOpen(false)}
                className="secondary-button"
              >
                Cancelar
              </button>
              <button type="submit" disabled={unlockBusy} className="primary-button">
                <LockKeyhole size={16} />
                <span>
                  {unlockBusy ? "Liberando…" : "Confirmar ressalva e avançar para próxima etapa"}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
