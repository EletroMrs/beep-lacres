import { SealColorBadge } from "@/components/SealColorBadge";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Trash2, ScanLine, Check } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SealScanner, type ScanSource } from "@/components/SealScanner";
import { StatusBadge } from "@/components/StatusBadge";
import {
  listSealColors,
  selectSealColor,
  addExpectedSeal,
  getOrder,
  releaseForProduction,
  removeExpectedSeal,
} from "@/services/api";
import { ALL_POSITIONS, type Order, type SealPosition, type SealColor } from "@/types/domain";
import { useActor } from "@/context/ProfileContext";
export const Route = createFileRoute("/orders/$id/seals")({
  head: () => ({ meta: [{ title: "Cadastro de lacres" }] }),
  component: SealsPage,
});
function SealsPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const actor = useActor();
  const [colors, setColors] = useState<SealColor[]>([]);
  useEffect(() => {
    listSealColors()
      .then(setColors)
      .catch((e) => toast.error(e.message));
  }, []);
  const [order, setOrder] = useState<Order | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try {
      setOrder(await getOrder(id));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar a ordem");
    }
  }, [id]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  if (!order)
    return (
      <AppShell>
        <div className="notice">{error || "Carregando ordem…"}</div>
      </AppShell>
    );
  const canEdit =
    ["admin", "lideranca"].includes(actor.profile) && order.status === "aguardando_cadastro_lacres";
  async function scan(code: string, source: ScanSource) {
    await addExpectedSeal(id, code, { entryMethod: source, actor });
    await refresh();
    toast.success("Lacre cadastrado");
  }
  async function remove(position: SealPosition) {
    if (busy) return;
    setBusy(true);
    try {
      await removeExpectedSeal(id, position, actor);
      await refresh();
      toast.success("Lacre removido do cadastro. Seu número permanece reservado a esta ordem.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao remover");
    } finally {
      setBusy(false);
    }
  }
  async function release() {
    if (busy) return;
    setBusy(true);
    try {
      await releaseForProduction(id, actor);
      toast.success("Ordem liberada para conferência");
      await nav({ to: "/" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap justify-between items-end gap-4">
        <div>
          <span className="eyebrow">PREPARAÇÃO DA ORDEM</span>
          <h1 className="mt-2 font-semibold">Cadastro dos 6 lacres</h1>
          <p className="page-description">
            {order.code} · {order.placa} · {order.destino}
          </p>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel">
          <span className="section-icon">
            <ScanLine size={25} />
          </span>
          <h2 className="mt-5 text-lg font-medium">Leia e confirme o número</h2>
          <p className="page-description mb-6">
            Cadastre seis lacres únicos, sem escolher saída, boca ou posição. Cada número será
            confirmado antes de salvar.
          </p>
          <div className="mb-6">
            <h3 className="field-label mb-3">Cor dos lacres</h3>
            {canEdit && (!order.expectedSeals.length || !order.sealColor) ? (
              <div className="flex flex-wrap gap-2">
                {colors
                  .filter((c) => c.active)
                  .map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      disabled={busy}
                      aria-pressed={order.sealColor?.id === c.id}
                      className={`color-choice ${order.sealColor?.id === c.id ? "selected" : ""}`}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          setOrder(await selectSealColor(id, c.id));
                        } catch (e) {
                          toast.error(e instanceof Error ? e.message : "Erro");
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <SealColorBadge color={c} />
                    </button>
                  ))}
              </div>
            ) : (
              <SealColorBadge color={order.sealColor} />
            )}
            {!order.sealColor && (
              <p className="text-xs text-muted-foreground mt-3">
                Escolha a cor antes de registrar o primeiro lacre.
              </p>
            )}
          </div>
          {canEdit && order.sealColor && order.expectedSeals.length < 6 ? (
            <SealScanner
              confirmBeforeSave
              onScan={scan}
              disabled={busy}
              placeholder="Bipe ou digite o próximo lacre"
            />
          ) : !order.sealColor && canEdit ? null : order.expectedSeals.length === 6 ? (
            <div className="notice text-success">Todos os 6 lacres cadastrados.</div>
          ) : (
            <div className="notice">
              Cadastro disponível apenas para liderança ou administrador antes da liberação.
            </div>
          )}
        </section>
        <section className="panel">
          <div className="flex justify-between items-center mb-5">
            <h2 className="font-medium">Lacres da ordem</h2>
            <span className="font-mono text-brand text-sm">{order.expectedSeals.length} / 6</span>
          </div>
          <div className="space-y-2">
            {ALL_POSITIONS.map((slot, i) => {
              const seal = order.expectedSeals.find((s) => s.position === slot);
              return (
                <div
                  key={slot}
                  className="flex items-center justify-between gap-3 rounded-xl border border-panel-border bg-panel-elev/40 p-4"
                >
                  <div className="flex items-center gap-3">
                    <span
                      style={
                        seal && order.sealColor
                          ? {
                              borderColor: order.sealColor.hex + "55",
                              backgroundColor: order.sealColor.hex + "12",
                              color: order.sealColor.hex,
                            }
                          : undefined
                      }
                      className={`user-avatar ${seal ? "text-success" : ""}`}
                    >
                      {seal ? <Check size={16} /> : i + 1}
                    </span>
                    <div>
                      <p className="text-[10px] text-muted-foreground">Lacre {i + 1}</p>
                      <p className="font-mono text-sm mt-1">
                        {seal?.code || "Aguardando cadastro"}
                      </p>
                    </div>
                  </div>
                  {seal && canEdit && (
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Remover lacre ${seal.code}`}
                      onClick={() => void remove(slot)}
                      className="text-muted-foreground hover:text-danger"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <button
            type="button"
            disabled={!canEdit || order.expectedSeals.length !== 6 || busy}
            className="primary-button w-full mt-6"
            onClick={() => void release()}
          >
            Liberar para conferência da produção
          </button>
        </section>
      </div>
    </AppShell>
  );
}
