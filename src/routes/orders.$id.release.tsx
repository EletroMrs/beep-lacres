import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { getOrder, leadershipRelease } from "@/services/api";
import type { Order } from "@/types/domain";
import { useActor, useProfile } from "@/context/ProfileContext";

export const Route = createFileRoute("/orders/$id/release")({
  head: () => ({ meta: [{ title: "Liberação da Liderança" }] }),
  component: ReleasePage,
});

const CHECKS = [
  ["carretaCorreta", "Carreta correta"],
  ["tanqueCorreto", "Tanque correto"],
  ["produtoCorreto", "Produto correto"],
  ["loteCorreto", "Lote correto"],
  ["linhaConectada", "Linha conectada corretamente"],
  ["manobrasOK", "Manobras realizadas corretamente"],
  ["valvulasOK", "Válvulas na posição correta"],
  ["condicaoSegura", "Condição segura para carregamento"],
  ["lotoRemovido", "Retirada do bloqueio LOTO confirmada"],
] as const;

function ReleasePage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const actor = useActor();
  const { userName, userRE } = useProfile();
  const [order, setOrder] = useState<Order | null>(null);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [leaderName, setLeaderName] = useState(userName);
  const [leaderRE, setLeaderRE] = useState(userRE);
  const [pin, setPin] = useState("");
  const [observation, setObservation] = useState("");

  const refresh = () => getOrder(id).then((o) => o && setOrder(o));
  useEffect(() => { void refresh(); }, [id]);
  if (!order) return <AppShell><div>Carregando...</div></AppShell>;

  const isLeader = actor.profile === "lideranca" || actor.profile === "admin";

  async function submit() {
    try {
      await leadershipRelease(id, {
        carretaCorreta: !!checks.carretaCorreta,
        tanqueCorreto: !!checks.tanqueCorreto,
        produtoCorreto: !!checks.produtoCorreto,
        loteCorreto: !!checks.loteCorreto,
        linhaConectada: !!checks.linhaConectada,
        manobrasOK: !!checks.manobrasOK,
        valvulasOK: !!checks.valvulasOK,
        condicaoSegura: !!checks.condicaoSegura,
        lotoRemovido: !!checks.lotoRemovido,
        leaderName, leaderRE, pin, observation,
      }, actor);
      toast.success("Carregamento liberado");
      nav({ to: "/orders/$id/loading", params: { id } });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }

  const allChecked = CHECKS.every(([k]) => checks[k]);

  return (
    <AppShell>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="font-mono text-sm text-brand">{order.code}</div>
          <h1 className="text-2xl font-semibold">Liberação da liderança</h1>
          <div className="text-sm text-muted-foreground">Placa {order.placa} · Tanque {order.tanque} · Produto {order.produtoCodigo} · Lote {order.lote}</div>
        </div>
        <StatusBadge status={order.status} />
      </div>

      {!isLeader && (
        <div className="mb-4 rounded-md border border-warn bg-warn/10 p-3 text-warn">
          Apenas Liderança ou Admin pode liberar. Troque o perfil no cabeçalho.
        </div>
      )}

      <div className="rounded-lg border border-panel-border bg-panel p-6">
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {CHECKS.map(([k, label]) => (
            <label key={k} className="flex cursor-pointer items-center gap-3 rounded border border-panel-border bg-panel-elev px-3 py-2">
              <input
                type="checkbox"
                checked={!!checks[k]}
                onChange={(e) => setChecks({ ...checks, [k]: e.target.checked })}
                className="h-4 w-4"
              />
              <span className="text-sm">{label}</span>
            </label>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-panel-border pt-4 md:grid-cols-3">
          <label className="text-xs">Nome da liderança
            <input value={leaderName} onChange={(e) => setLeaderName(e.target.value)} className="mt-1 w-full rounded-md border border-panel-border bg-background px-2 py-1.5 text-sm" />
          </label>
          <label className="text-xs">RE
            <input value={leaderRE} onChange={(e) => setLeaderRE(e.target.value)} className="mt-1 w-full rounded-md border border-panel-border bg-background px-2 py-1.5 text-sm" />
          </label>
          <label className="text-xs">PIN de confirmação
            <input value={pin} onChange={(e) => setPin(e.target.value)} type="password" placeholder="****" className="mt-1 w-full rounded-md border border-panel-border bg-background px-2 py-1.5 text-sm" />
          </label>
          <label className="text-xs md:col-span-3">Observação
            <textarea value={observation} onChange={(e) => setObservation(e.target.value)} rows={2} className="mt-1 w-full rounded-md border border-panel-border bg-background px-2 py-1.5 text-sm" />
          </label>
        </div>

        <button
          disabled={!isLeader || !allChecked || !pin}
          onClick={submit}
          className="mt-4 w-full rounded-md bg-success px-4 py-3 font-medium text-background hover:bg-success/90 disabled:opacity-40"
        >
          Liberar carregamento (LOTO retirado)
        </button>
      </div>
    </AppShell>
  );
}
