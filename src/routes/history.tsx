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
      <h1 className="mb-4 text-2xl font-semibold">Histórico de ordens</h1>
      <div className="rounded-lg border border-panel-border bg-panel">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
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
              <tr key={o.id} className="border-t border-panel-border">
                <td className="p-3 font-mono text-brand">{o.code}</td>
                <td className="p-3">{new Date(o.createdAt).toLocaleDateString("pt-BR")}</td>
                <td className="p-3">{o.placa}</td>
                <td className="p-3">{o.destino}</td>
                <td className="p-3">{o.produtoCodigo}</td>
                <td className="p-3"><StatusBadge status={o.status} /></td>
                <td className="p-3 text-right">
                  <Link to="/orders/$id/report" params={{ id: o.id }} className="text-brand hover:underline">Ver relatório</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
