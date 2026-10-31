import { SealColorBadge } from "@/components/SealColorBadge";
import { DateInput } from "@/components/DateInput";
import { formatDate, formatDateTime, todayISO } from "@/lib/dates";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { FileBarChart2, Download, Search, ArrowUpRight } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { listOrders } from "@/services/api";
import { STATUS_LABELS } from "@/config/status";
import type { Order } from "@/types/domain";
export const Route = createFileRoute("/history")({
  head: () => ({ meta: [{ title: "Relatórios e histórico — Controle de Lacres" }] }),
  component: HistoryPage,
});
function HistoryPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [q, setQ] = useState("");
  const [scope, setScope] = useState("encerradas");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    listOrders()
      .then((data) => {
        if (active) setOrders(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const filtered = orders.filter((o) => {
    const day = todayISO(new Date(o.createdAt));
    return (
      (scope === "todas" ||
        (scope === "encerradas"
          ? ["finalizado", "cancelado"].includes(o.status)
          : !["finalizado", "cancelado"].includes(o.status))) &&
      (!status || o.status === status) &&
      (!from || day >= from) &&
      (!to || day <= to) &&
      [o.code, o.placa, o.destino, o.produtoCodigo, o.createdBy].some((v) =>
        v?.toLowerCase().includes(q.toLowerCase()),
      )
    );
  });
  const exportCSV = () => {
    const cell = (v: unknown) =>
      '"' +
      String(v ?? "")
        .replace(/^[=+@-]/, "' $&")
        .replaceAll('"', '""') +
      '"';
    const rows = [
      [
        "Ordem",
        "Data",
        "Placa",
        "Destino",
        "Transportadora",
        "Produto",
        "Lote",
        "Volume programado (L)",
        "Volume carregado (L)",
        "Status",
        "Responsável",
        "Revisão portaria",
        "Cor dos lacres",
        "Finalizado por",
      ],
      ...filtered.map((o) => [
        o.code,
        formatDateTime(o.createdAt),
        o.placa,
        o.destino,
        o.transportadora,
        o.produtoCodigo,
        o.lote,
        o.volumeProgramado,
        o.loading.volumeLoaded,
        STATUS_LABELS[o.status],
        o.createdBy,
        o.gateFinishedAt ? formatDateTime(o.gateFinishedAt) : "Pendente",
        o.sealColor?.name,
        o.finalizedBy,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(["\ufeff" + rows.map((row) => row.map(cell).join(";")).join("\r\n")], {
        type: "text/csv;charset=utf-8;",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "historico-lacres.csv";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">RASTREABILIDADE</span>
          <h1 className="mt-2 font-semibold">Relatórios e histórico</h1>
          <p className="page-description">
            Consulte carregamentos, conferências e registros de cada ordem.
          </p>
        </div>
        <button className="secondary-button" disabled={!filtered.length} onClick={exportCSV}>
          <Download size={16} />
          Exportar CSV
        </button>
      </div>
      <div role="tablist" aria-label="Período operacional" className="flex flex-wrap gap-2 mb-5">
        {[
          ["encerradas", "Encerradas"],
          ["andamento", "Em andamento"],
          ["todas", "Todas as ordens"],
        ].map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={scope === value}
            className="tab-button"
            onClick={() => {
              setScope(value);
              setStatus("");
            }}
          >
            {label} (
            {
              orders.filter(
                (o) =>
                  value === "todas" ||
                  (value === "encerradas"
                    ? ["finalizado", "cancelado"].includes(o.status)
                    : !["finalizado", "cancelado"].includes(o.status)),
              ).length
            }
            )
          </button>
        ))}
      </div>
      <div className="filter-bar items-end">
        <label className="flex items-center gap-2 flex-1 self-center min-w-40">
          <Search size={16} className="text-muted-foreground" />
          <input
            aria-label="Buscar no histórico"
            className="bg-transparent outline-none text-sm w-full"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Ordem, placa, destino…"
          />
        </label>
        <label className="field-label text-[10px]">
          De
          <DateInput className="form-input mt-1" value={from} onChange={setFrom} />
        </label>
        <label className="field-label text-[10px]">
          Até
          <DateInput min={from} className="form-input mt-1" value={to} onChange={setTo} />
        </label>
        <label className="field-label text-[10px]">
          Etapa
          <select
            className="form-input mt-1"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Todas</option>
            {Object.entries(STATUS_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        {filtered.length} {filtered.length === 1 ? "ordem encontrada" : "ordens encontradas"}
      </p>
      {error ? (
        <div role="alert" className="notice text-danger">
          {error}
        </div>
      ) : loading ? (
        <div className="notice">Carregando histórico…</div>
      ) : !filtered.length ? (
        <div className="empty-state">
          <span className="section-icon mb-5">
            <FileBarChart2 size={26} />
          </span>
          <h2 className="font-medium">Nenhuma ordem neste período</h2>
          <p>Os relatórios ficarão disponíveis conforme os carregamentos forem cadastrados.</p>
        </div>
      ) : (
        <div className="history-table rounded-xl border border-panel-border bg-panel overflow-x-auto">
          <table className="data-table min-w-[780px]">
            <thead>
              <tr>
                <th>Ordem / data</th>
                <th>Carreta</th>
                <th>Destino / produto</th>
                <th>Status</th>
                <th>Portaria</th>
                <th>Relatório</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.id}>
                  <td data-label="Ordem">
                    <div className="font-mono text-xs text-brand">{o.code}</div>
                    <div className="text-[11px] text-muted-foreground mt-1.5">
                      {formatDate(o.createdAt)}
                    </div>
                  </td>
                  <td data-label="Carreta" className="font-medium">
                    {o.placa}
                    <div className="mt-2">
                      <SealColorBadge color={o.sealColor} />
                    </div>
                  </td>
                  <td data-label="Material / destino">
                    {o.destino}
                    <div className="text-[11px] text-muted-foreground mt-1.5">
                      {o.produtoCodigo} · {o.lote}
                    </div>
                  </td>
                  <td data-label="Situação">
                    <StatusBadge status={o.status} />
                  </td>
                  <td
                    data-label="Portaria"
                    className={`text-xs ${o.gateFinishedAt ? "text-success" : "text-muted-foreground"}`}
                  >
                    {o.gateFinishedAt ? formatDateTime(o.gateFinishedAt) : "Pendente"}
                  </td>
                  <td data-label="Relatório">
                    <Link
                      className="inline-flex items-center gap-1 text-brand text-xs"
                      to="/orders/$id/report"
                      params={{ id: o.id }}
                    >
                      Abrir
                      <ArrowUpRight size={14} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}
