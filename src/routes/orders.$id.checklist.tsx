import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ShieldAlert, CalendarCheck } from "lucide-react";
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
import { useActor } from "@/context/ProfileContext";
export const Route = createFileRoute("/orders/$id/checklist")({
  head: () => ({ meta: [{ title: "Checklist da carreta" }] }),
  component: ChecklistPage,
});
const emptyExtras = {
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
  const [order, setOrder] = useState<Order | null>(null),
    [extras, setExtras] = useState(emptyExtras),
    [busy, setBusy] = useState(false),
    [certificateBusy, setCertificateBusy] = useState(false),
    [error, setError] = useState("");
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
  const allowed =
    order.status === "aguardando_checklist" && ["admin", "operador"].includes(actor.profile);
  const state = hygieneState(extras.hygieneCertDate);
  const due = addCalendarMonths(extras.hygieneCertDate);
  async function answer(itemId: string, answer: ChecklistAnswer, observation?: string) {
    try {
      setOrder(await answerChecklist(id, itemId, answer, observation, actor));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
      await refresh();
    }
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
  async function approve() {
    const reason = prompt("Justificativa obrigatória para desbloqueio:");
    if (!reason?.trim()) return;
    try {
      setOrder(await unblock(id, "aguardando_checklist", reason, actor));
      toast.success("Desbloqueio registrado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    }
  }
  async function finalize() {
    if (busy || certificateBusy) return;
    if (state !== "valid")
      return toast.error("Informe uma data válida de higienização, com menos de três meses.");
    setBusy(true);
    try {
      await finalizeChecklist(id, { ...extras, hygieneCertValidity: due }, actor);
      toast.success("Checklist aprovado");
      await nav({ to: "/orders/$id/bottom", params: { id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
      await refresh();
    } finally {
      setBusy(false);
    }
  }
  const complete = DEFAULT_CHECKLIST.every((item) =>
    order.checklist.responses.some(
      (r) => r.itemId === item.id && (r.answer !== "nao" || r.exceptionApprovedBy),
    ),
  );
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
      {order.status === "bloqueado_checklist" && (
        <div className="block-notice mb-5">
          <ShieldAlert size={20} />
          <p className="text-sm">
            {order.blockReason}. Solicite a análise do administrador em Cadastros.
          </p>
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
            Nº inspeção Inmetro
            <input
              className="form-input mt-2"
              disabled={!allowed || busy}
              value={extras.inmetroInspection}
              onChange={(e) => setExtras({ ...extras, inmetroInspection: e.target.value })}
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
        <h2 className="font-medium mb-5">Condições de carregamento</h2>
        <div className="space-y-3">
          {DEFAULT_CHECKLIST.map((item, index) => {
            const response = order.checklist.responses.find((r) => r.itemId === item.id),
              negative = response?.answer === "nao" && !response.exceptionApprovedBy;
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 ${negative ? "border-danger bg-danger/5" : "border-panel-border bg-panel-elev/40"}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm">
                    <span className="text-muted-foreground mr-2">{index + 1}.</span>
                    {item.label}
                  </p>
                  <div className="flex gap-2">
                    {(["sim", "nao", ...(item.allowNA ? ["na"] : [])] as ChecklistAnswer[]).map(
                      (value) => (
                        <button
                          key={value}
                          type="button"
                          disabled={!allowed || busy || certificateBusy}
                          className={`rounded-lg px-4 py-2 text-xs font-semibold ${response?.answer === value ? (value === "sim" ? "bg-success text-background" : value === "nao" ? "bg-danger text-white" : "bg-warn text-background") : "bg-panel text-muted-foreground"}`}
                          onClick={() => {
                            if (value === "nao") {
                              const note = prompt("Descreva a observação para resposta 'Não':");
                              if (note) void answer(item.id, value, note);
                            } else void answer(item.id, value);
                          }}
                        >
                          {value === "sim" ? "Sim" : value === "nao" ? "Não" : "N/A"}
                        </button>
                      ),
                    )}
                  </div>
                </div>
                {response?.observation && (
                  <p className="mt-2 text-xs text-muted-foreground">{response.observation}</p>
                )}
                {negative && actor.profile === "admin" && order.blockType !== "hygiene_expired" && (
                  <button
                    type="button"
                    onClick={() => void approve()}
                    className="secondary-button mt-3 text-warn"
                  >
                    Desbloquear com justificativa
                  </button>
                )}
                {response?.exceptionApprovedBy && (
                  <p className="mt-2 text-xs text-warn">
                    Exceção aprovada por {response.exceptionApprovedBy}
                  </p>
                )}
              </div>
            );
          })}
        </div>
        <button
          type="button"
          disabled={!allowed || busy || certificateBusy || !complete || state !== "valid"}
          onClick={() => void finalize()}
          className="primary-button mt-6 w-full"
        >
          {busy ? "Salvando…" : "Aprovar checklist e prosseguir para lacres inferiores"}
        </button>
      </section>
    </AppShell>
  );
}
