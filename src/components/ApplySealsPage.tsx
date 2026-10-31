import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "./AppShell";
import { SealScanner } from "./SealScanner";
import { StatusBadge } from "./StatusBadge";
import { getOrder, applySeal } from "@/services/api";
import { useActor } from "@/context/ProfileContext";
import type { Order } from "@/types/domain";
export function ApplySealsPage({ id, stage }: { id: string; stage: "inferior" | "superior" }) {
  const actor = useActor();
  const nav = useNavigate();
  const [order, setOrder] = useState<Order | null>(null),
    [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try {
      const result = await getOrder(id);
      setOrder(result);
      setError("");
      return result;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar");
      throw e;
    }
  }, [id]);
  useEffect(() => {
    void refresh().catch(() => {});
  }, [refresh]);
  if (!order)
    return (
      <AppShell>
        <div className="notice">{error || "Carregando aplicação…"}</div>
      </AppShell>
    );
  const applied = order.appliedSeals.filter((s) => s.stage === stage);
  const done = applied.length === 3;
  const expectedStatus =
    stage === "inferior" ? "aguardando_lacres_inferiores" : "aguardando_lacres_superiores";
  const next = stage === "inferior" ? "/orders/$id/release" : "/orders/$id/gate";
  async function scan(code: string) {
    try {
      const result = await applySeal(id, code, actor);
      setOrder(result);
      toast.success("Lacre validado e aplicado");
      if (result.appliedSeals.filter((s) => s.stage === stage).length === 3)
        await nav({ to: next, params: { id } });
    } catch (e) {
      await refresh();
      throw e;
    }
  }
  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">APLICAÇÃO DOS LACRES</span>
          <h1 className="mt-2 font-semibold">
            Lacres {stage === "inferior" ? "inferiores" : "superiores"}
          </h1>
          <p className="page-description">
            {order.code} · {order.placa} · {order.destino}
          </p>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel">
          <span className="section-icon">
            <ScanLine size={24} />
          </span>
          <h2 className="mt-5 text-lg font-medium">Bipe um lacre da ordem</h2>
          <p className="page-description mb-5">
            {stage === "inferior"
              ? "Leia três dos seis lacres cadastrados, em qualquer ordem."
              : "Leia os três lacres restantes, em qualquer ordem."}{" "}
            O sistema reconhece o número automaticamente, sem selecionar posição.
          </p>
          {done ? (
            <div className="notice text-success">Os três lacres desta etapa foram aplicados.</div>
          ) : (
            <SealScanner
              onScan={scan}
              disabled={
                order.status !== expectedStatus || !["admin", "operador"].includes(actor.profile)
              }
              placeholder="Bipe ou digite o lacre aplicado"
            />
          )}
        </section>
        <section className="panel">
          <div className="flex justify-between items-center mb-5">
            <h2 className="font-medium">Aplicados nesta etapa</h2>
            <span className="text-brand font-mono text-sm">{applied.length} / 3</span>
          </div>
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex items-center gap-3 border border-panel-border bg-panel-elev/40 rounded-xl p-4"
              >
                <span className={`user-avatar ${applied[i] ? "text-success" : ""}`}>
                  {applied[i] ? <Check size={17} /> : i + 1}
                </span>
                <div>
                  <p className="text-xs text-muted-foreground">Leitura {i + 1}</p>
                  <p className="font-mono text-sm mt-1">
                    {applied[i]?.code || "Aguardando leitura física"}
                  </p>
                </div>
              </div>
            ))}
          </div>
          {done && (
            <button
              type="button"
              className="primary-button w-full mt-6"
              onClick={() => nav({ to: next, params: { id } })}
            >
              Prosseguir para{" "}
              {stage === "inferior" ? "liberação da liderança" : "motorista e portaria"}
            </button>
          )}
        </section>
      </div>
    </AppShell>
  );
}
