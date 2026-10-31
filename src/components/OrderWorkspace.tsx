import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { ShieldAlert, LockKeyhole, Check, X, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ORDER_UPDATED, sessionScope } from "@/services/orderCache";
import { deleteOrder, getOrder, unblock } from "@/services/api";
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
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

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
  const isAdmin = actor.profile === "admin";

  async function handleDeleteOrder() {
    if (!id) return;
    setDeleteBusy(true);
    try {
      await deleteOrder(id);
      toast.success(`Ordem ${order?.code || ""} excluída com sucesso.`);
      setDeleteConfirmOpen(false);
      await nav({ to: "/" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao excluir ordem");
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="order-progress flex-1 !mb-0" aria-label="Etapas da ordem">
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

        {isAdmin && (
          <button
            type="button"
            onClick={() => setDeleteConfirmOpen(true)}
            title="Excluir esta ordem permanentemente (exclusivo Administrador)"
            className="secondary-button !py-2 !px-3 text-xs !text-danger !border-danger/30 hover:!bg-danger/10 shrink-0"
          >
            <Trash2 size={14} />
            <span>Excluir ordem</span>
          </button>
        )}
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
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setOpen(false)}
                className="login-close-btn"
              >
                <X size={18} />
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

      {deleteConfirmOpen && (
        <div className="modal-backdrop backdrop-blur-md">
          <div className="modal-card max-w-md">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="section-icon !w-10 !h-10 !rounded-xl bg-danger/10 text-danger">
                  <Trash2 size={20} />
                </span>
                <div>
                  <span className="eyebrow !text-danger">AÇÃO EXCLUSIVA DE ADMINISTRADOR</span>
                  <h2 className="text-lg font-bold mt-0.5">Excluir ordem permanentemente?</h2>
                </div>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setDeleteConfirmOpen(false)}
                className="login-close-btn"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-panel-border bg-panel-elev p-3.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Ordem:</span>
                <strong className="font-mono text-foreground">{order.code}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Material / Lote:</span>
                <strong className="text-foreground">
                  {order.produtoCodigo} · Lote {order.lote}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Carreta / Destino:</span>
                <strong className="text-foreground">
                  {order.placa} · {order.destino}
                </strong>
              </div>
            </div>

            <p className="mt-3 text-xs text-muted-foreground leading-relaxed">
              Esta ação removerá todo o card, histórico e lacres vinculados a esta ordem do banco de
              dados. Ideal para remover ordens de teste ou abertas incorretamente.
            </p>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleteConfirmOpen(false)}
                className="secondary-button"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => void handleDeleteOrder()}
                className="primary-button !bg-danger hover:!bg-danger/90"
              >
                <Trash2 size={15} />
                <span>{deleteBusy ? "Excluindo…" : "Sim, excluir ordem"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
