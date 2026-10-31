import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { ShieldAlert, LockKeyhole, Check, X } from "lucide-react";
import { toast } from "sonner";
import { ORDER_UPDATED, sessionScope } from "@/services/orderCache";
import { getOrder, unblock } from "@/services/api";
import { useActor, useProfile } from "@/context/ProfileContext";
import type { Order } from "@/types/domain";

const STEPS = [
  ["aguardando_cadastro_lacres", "Cadastro"],
  ["aguardando_conferencia_inicial", "Conferência"],
  ["aguardando_checklist", "Checklist"],
  ["aguardando_lacres_inferiores", "Saídas"],
  ["aguardando_lideranca", "Liderança"],
  ["liberado_para_carregamento", "Carga"],
  ["aguardando_lacres_superiores", "Bocas"],
  ["aguardando_portaria", "Motorista e portaria"],
];

export function OrderWorkspace({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const match = pathname.match(/^\/orders\/([^/]+)\/([^/]+)$/);
  const id = match?.[1],
    page = match?.[2];
  const actor = useActor();
  const nav = useNavigate();
  const { user, openLogin } = useProfile();
  const userId = user?.id;
  const [order, setOrder] = useState<Order | null>(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id || !userId) {
      setOrder(null);
      return;
    }
    let active = true;
    const load = () => {
      getOrder(id)
        .then((o) => {
          if (active) setOrder(o);
        })
        .catch(() => {});
    };
    load();
    const updated = (event: Event) => {
      const { order: next, scope } = (event as CustomEvent<{ order: Order; scope: string }>).detail;
      if (active && next.id === id && scope === sessionScope()) setOrder(next);
    };
    window.addEventListener(ORDER_UPDATED, updated);
    return () => {
      active = false;
      window.removeEventListener(ORDER_UPDATED, updated);
    };
  }, [id, userId]);

  if (!id || !order) return <>{children}</>;

  const blocked = order.status.startsWith("bloqueado");
  const source = order.blockedFrom || order.status;
  const stage = ["em_carregamento", "carregamento_pausado"].includes(source)
    ? "liberado_para_carregamento"
    : source === "aguardando_motorista"
      ? "aguardando_portaria"
      : source;
  const current = stage === "finalizado" ? STEPS.length : STEPS.findIndex((s) => s[0] === stage);

  const permitted =
    page === "report" ||
    (page === "seals" || page === "release"
      ? ["admin", "lideranca"]
      : page === "gate" || page === "driver"
        ? ["admin", "portaria"]
        : page === "checklist"
          ? ["admin", "lideranca", "operador"]
          : ["admin", "operador"]
    ).includes(actor.profile);

  const readonly =
    page !== "report" &&
    page !== "checklist" &&
    (blocked || ["finalizado", "cancelado"].includes(order.status) || !permitted);

  const canUnblock = ["admin", "lideranca"].includes(actor.profile);

  return (
    <>
      <div className="order-progress print:hidden" aria-label="Etapas da ordem">
        {STEPS.map(([key, label], i) => (
          <div
            key={key}
            className={`progress-step ${i === current ? "current" : i < current ? "complete" : ""}`}
          >
            <span>{i < current ? <Check size={11} /> : i + 1}</span>
            <p>{label}</p>
          </div>
        ))}
      </div>

      {blocked && page !== "checklist" && (
        <div role="alert" className="block-notice print:hidden">
          <ShieldAlert size={22} className="shrink-0" />
          <div className="flex-1">
            <strong className="text-sm">Ordem bloqueada</strong>
            <p className="mt-1 text-xs">
              {order.blockReason}. A continuidade depende da liberação com ressalva pela Liderança
              ou Administrador.
            </p>
          </div>
          {canUnblock && (
            <button
              className="secondary-button"
              onClick={() =>
                order.blockType === "hygiene_expired" ? nav({ to: "/admin" }) : setOpen(true)
              }
            >
              <LockKeyhole size={14} />
              {order.blockType === "hygiene_expired"
                ? "Revisar certificado"
                : "Desbloquear com ressalva"}
            </button>
          )}
        </div>
      )}

      {!permitted && (
        <div className="notice mb-5 print:hidden">
          {page === "release"
            ? "Esta etapa é exclusiva da liderança ou do administrador/supervisor. O operador não pode liberar o carregamento. Troque de usuário para uma liderança realizar a liberação; depois, um operador poderá continuar."
            : page === "gate" || page === "driver"
              ? "Esta etapa é exclusiva da portaria ou do administrador/supervisor. Troque de usuário para registrar o motorista e revisar a saída."
              : "Esta etapa deve ser realizada por um operador ou administrador. Troque de usuário para continuar com o perfil responsável."}
          <button
            type="button"
            className="secondary-button mt-3"
            onClick={() => openLogin(pathname)}
          >
            {page === "release" ? "Trocar para liderança" : "Trocar usuário"}
          </button>
        </div>
      )}

      <fieldset disabled={readonly} className="min-w-0 border-0 p-0 m-0">
        {children}
      </fieldset>

      {open && (
        <div className="modal-backdrop">
          <form
            className="modal-card"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const updated = await unblock(
                  id,
                  order.blockedFrom || "aguardando_conferencia_inicial",
                  reason,
                  actor,
                );
                toast.success("Ordem desbloqueada com ressalva");
                setOpen(false);
                if (updated.status === "aguardando_lacres_inferiores") {
                  await nav({ to: "/orders/$id/bottom", params: { id } });
                } else {
                  await nav({ to: "/" });
                }
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Erro");
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Desbloquear ordem com ressalva</h2>
              <button type="button" aria-label="Fechar" onClick={() => setOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <p className="page-description">
              {order.code} · {order.blockReason}
            </p>
            <label className="field-label mt-5">
              Observação / Ressalva obrigatória
              <textarea
                required
                minLength={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={4}
                placeholder="Descreva a observação ou ressalva para o desbloqueio…"
                className="form-input mt-2"
              />
            </label>
            <p className="mt-3 text-xs text-muted-foreground">
              O responsável e a ressalva ficarão registrados na auditoria da ordem.
            </p>
            <button disabled={busy} className="primary-button mt-6 w-full">
              Registrar ressalva e desbloquear
            </button>
          </form>
        </div>
      )}
    </>
  );
}
