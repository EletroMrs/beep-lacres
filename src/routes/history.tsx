import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { listOrders } from "@/services/api";
import type { Order } from "@/types/domain";

export const Route = createFileRoute("/history")({
  head: () => ({ meta: [{ title: "Histórico" }] }),
  component: HistoryPage,
});

function HistoryPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  useEffect(() => { listOrders().then(setOrders); }, []);
  return (
    <AppShell>
      <h1 className="mb-4 text-2xl font-bold tracking-tight">Histórico de ordens</h1>
      <div className="rounded-lg border border-panel-border bg-panel overflow-hidden">
        {/* Table for Desktop */}
        <table className="w-full text-sm hidden sm:table">
          <thead className="text-xs text-muted-foreground bg-panel-elev">
            <tr>
              <th className="p-3 text-left">Ordem</th>
              <th className="p-3 text-left">Data</th>
              <th className="p-3 text-left">Placa</th>
              <th className="p-3 text-left">Destino</th>
              <th className="p-3 text-left">Produto</th>
              <th className="p-3 text-left">Status</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-t border-panel-border hover:bg-panel-elev/40 transition">
                <td className="p-3 font-mono text-brand">{o.code}</td>
                <td className="p-3">{new Date(o.createdAt).toLocaleDateString("pt-BR")}</td>
                <td className="p-3 font-semibold">{o.placa}</td>
                <td className="p-3">{o.destino}</td>
                <td className="p-3">{o.produtoCodigo}</td>
                <td className="p-3"><StatusBadge status={o.status} /></td>
                <td className="p-3 text-right">
                  <Link to="/orders/$id/report" params={{ id: o.id }} className="text-brand hover:underline font-semibold">Ver relatório</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Card list for Mobile */}
        <div className="divide-y divide-panel-border sm:hidden">
          {orders.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">Nenhuma ordem no histórico.</div>
          ) : (
            orders.map((o) => (
              <div key={o.id} className="p-4 flex flex-col gap-2 bg-panel hover:bg-panel-elev/30 transition">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm text-brand">{o.code}</span>
                  <span className="text-xs text-muted-foreground">{new Date(o.createdAt).toLocaleDateString("pt-BR")}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="text-base font-semibold">{o.placa}</div>
                  <StatusBadge status={o.status} />
                </div>
                <div className="text-xs text-muted-foreground">
                  Destino: <span className="text-foreground">{o.destino}</span> · Produto: <span className="text-foreground">{o.produtoCodigo}</span>
                </div>
                <div className="flex justify-end mt-1">
                  <Link
                    to="/orders/$id/report"
                    params={{ id: o.id }}
                    className="text-xs font-bold text-brand bg-brand/10 hover:bg-brand/20 active:scale-95 px-3 py-2 rounded transition"
                  >
                    Ver relatório
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}
