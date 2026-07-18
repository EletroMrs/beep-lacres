import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { listOrders } from "@/services/api";
import type { Order } from "@/types/domain";
import { STATUS_LABELS } from "@/config/status";
import { Search, Plus } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [{ title: "Painel de Ordens — Controle de Lacres" }],
  }),
  component: Dashboard,
});

function nextRoute(o: Order): string {
  switch (o.status) {
    case "rascunho":
    case "aguardando_cadastro_lacres":
      return `/orders/${o.id}/seals`;
    case "aguardando_conferencia_inicial":
      return `/orders/${o.id}/verify`;
    case "aguardando_checklist":
    case "bloqueado_checklist":
      return `/orders/${o.id}/checklist`;
    case "aguardando_lacres_inferiores":
      return `/orders/${o.id}/bottom`;
    case "aguardando_lideranca":
      return `/orders/${o.id}/release`;
    case "liberado_para_carregamento":
    case "em_carregamento":
      return `/orders/${o.id}/loading`;
    case "aguardando_lacres_superiores":
      return `/orders/${o.id}/top`;
    case "aguardando_motorista":
      return `/orders/${o.id}/driver`;
    default:
      return `/orders/${o.id}/report`;
  }
}

function Dashboard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");

  useEffect(() => {
    listOrders().then(setOrders);
    const t = setInterval(() => listOrders().then(setOrders), 3000);
    return () => clearInterval(t);
  }, []);

  const filtered = orders.filter((o) => {
    if (statusFilter && o.status !== statusFilter) return false;
    if (!q) return true;
    const s = q.toLowerCase();
    return [o.code, o.placa, o.destino, o.produtoCodigo, o.tanque, o.lote]
      .some((v) => v?.toLowerCase().includes(s));
  });

  const grouped = filtered.reduce<Record<string, Order[]>>((acc, o) => {
    (acc[o.status] ??= []).push(o);
    return acc;
  }, {});

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Painel de Ordens</h1>
          <p className="text-xs text-muted-foreground hidden md:block">Gerencie e monitore o fluxo de lacração de carretas</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center w-full md:w-auto">
          <div className="flex flex-1 items-center gap-2 rounded-md border border-panel-border bg-panel-elev px-3 py-2.5 sm:py-2">
            <Search size={16} className="text-muted-foreground shrink-0" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar placa, ordem..."
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="flex-1 sm:flex-none rounded-md border border-panel-border bg-panel-elev px-3 py-2.5 text-sm focus:border-brand focus:outline-none"
            >
              <option value="">Todos status</option>
              {Object.entries(STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <Link 
              to="/orders/new" 
              className="flex items-center justify-center gap-1.5 rounded-md bg-brand px-4 py-2.5 text-sm font-medium text-brand-foreground hover:bg-brand/90 transition shadow-sm active:scale-95"
            >
              <Plus size={16} /> <span>Nova ordem</span>
            </Link>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-panel-border bg-panel p-10 text-center text-muted-foreground">
          Nenhuma ordem encontrada.
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([status, list]) => (
            <section key={status}>
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                {STATUS_LABELS[status as keyof typeof STATUS_LABELS]} <span className="text-xs">({list.length})</span>
              </h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {list.map((o) => {
                  const totalSeals = 7;
                  const applied = o.appliedSeals.length;
                  const verified = o.verifiedSeals.length;
                  return (
                    <Link
                      key={o.id}
                      to={nextRoute(o)}
                      className="block rounded-lg border border-panel-border bg-panel p-4 transition hover:border-brand hover:bg-panel-elev active:scale-[0.99] active:bg-panel-elev/60"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-sm text-brand">{o.code}</div>
                          <div className="text-base font-semibold">{o.placa}</div>
                          <div className="text-xs text-muted-foreground">{o.destino}</div>
                        </div>
                        <StatusBadge status={o.status} />
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <div className="text-muted-foreground">Produto</div>
                          <div className="font-medium">{o.produtoCodigo}</div>
                        </div>
                        <div>
                          <div className="text-muted-foreground">Tanque</div>
                          <div className="font-medium">{o.tanque}</div>
                        </div>
                        <div>
                          <div className="text-muted-foreground">Lote</div>
                          <div className="font-medium">{o.lote}</div>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between text-xs">
                        <div className="text-muted-foreground">
                          Lacres: <span className="text-foreground">{o.expectedSeals.length}/{totalSeals} cad.</span>
                          {" · "}
                          <span className="text-foreground">{verified}/{totalSeals} conf.</span>
                          {" · "}
                          <span className="text-foreground">{applied}/{totalSeals} apl.</span>
                        </div>
                        <div className="text-muted-foreground">{new Date(o.createdAt).toLocaleDateString("pt-BR")}</div>
                      </div>
                      {o.blockReason && (
                        <div className="mt-2 rounded bg-danger/15 px-2 py-1 text-xs text-danger">
                          {o.blockReason}
                        </div>
                      )}
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </AppShell>
  );
}
