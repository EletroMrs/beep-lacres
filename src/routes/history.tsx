import { SealColorBadge } from "@/components/SealColorBadge";
import { DateInput } from "@/components/DateInput";
import {
  computeFilledStats,
  formatDate,
  formatDateTime,
  getOrderFilledDateISO,
  getOrderFilledVolume,
  isOrderFilled,
} from "@/lib/dates";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  FileBarChart2,
  Download,
  Search,
  ArrowUpRight,
  Trash2,
  X,
  Truck,
  Calendar,
  CalendarDays,
  CalendarRange,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { useProfile } from "@/context/ProfileContext";
import { deleteOrder, listOrders } from "@/services/api";
import { STATUS_LABELS } from "@/config/status";
import type { Order } from "@/types/domain";

export const Route = createFileRoute("/history")({
  head: () => ({ meta: [{ title: "Relatórios e histórico — Seal Control" }] }),
  component: HistoryPage,
});

function HistoryPage() {
  const { profile } = useProfile();
  const isAdmin = profile === "admin";
  const [orders, setOrders] = useState<Order[]>([]);
  const [q, setQ] = useState("");
  const [scope, setScope] = useState("encerradas");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const confirmDelete = async () => {
    if (!orderToDelete) return;
    setDeleteBusy(true);
    try {
      await deleteOrder(orderToDelete.id);
      setOrders((prev) => prev.filter((item) => item.id !== orderToDelete.id));
      toast.success(`Ordem ${orderToDelete.code} excluída com sucesso.`);
      setOrderToDelete(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir a ordem.");
    } finally {
      setDeleteBusy(false);
    }
  };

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

  const filledStats = useMemo(() => computeFilledStats(orders), [orders]);

  const filtered = orders.filter((o) => {
    const day = getOrderFilledDateISO(o);
    return (
      (scope === "todas" ||
        (scope === "encerradas"
          ? isOrderFilled(o) || ["finalizado", "cancelado"].includes(o.status)
          : !["finalizado", "cancelado"].includes(o.status))) &&
      (!status || o.status === status) &&
      (!from || day >= from) &&
      (!to || day <= to) &&
      [o.code, o.placa, o.destino, o.produtoCodigo, o.createdBy].some((v) =>
        v?.toLowerCase().includes(q.toLowerCase()),
      )
    );
  });

  const filteredFilledVolume = useMemo(
    () =>
      filtered
        .filter((o) => o.status !== "cancelado")
        .reduce((acc, o) => acc + getOrderFilledVolume(o), 0),
    [filtered],
  );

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

      {/* RESUMO DE CARRETAS ENVASADAS E VOLUME (DIA / SEMANA / MÊS / ANO) */}
      <div className="kpi-strip history-volume-strip mb-6">
        {[
          {
            key: "day",
            label: "Envasadas no dia (Hoje)",
            bucket: filledStats.day,
            icon: Truck,
            tone: "is-success",
          },
          {
            key: "week",
            label: "Envasadas na semana",
            bucket: filledStats.week,
            icon: Calendar,
            tone: "is-brand",
          },
          {
            key: "month",
            label: "Envasadas no mês",
            bucket: filledStats.month,
            icon: CalendarDays,
            tone: "is-brand",
          },
          {
            key: "year",
            label: "Envasadas no ano",
            bucket: filledStats.year,
            icon: CalendarRange,
            tone: "is-brand",
          },
        ].map(({ key, label, bucket, icon: Icon, tone }) => {
          const activePeriod =
            from === bucket.fromISO && to === bucket.toISO && scope === "encerradas";
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                if (activePeriod) {
                  setFrom("");
                  setTo("");
                } else {
                  setScope("encerradas");
                  setFrom(bucket.fromISO);
                  setTo(bucket.toISO);
                }
              }}
              className={`kpi-card ${activePeriod ? "is-active" : ""}`}
              title="Clique para filtrar as carretas envasadas neste período"
            >
              <span className={`kpi-icon ${tone}`}>
                <Icon size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <span className="kpi-label">{label}</span>
                <div className="flex items-baseline gap-2 flex-wrap mt-0.5">
                  <strong className="kpi-value">
                    {bucket.count}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      {bucket.count === 1 ? "carreta" : "carretas"}
                    </span>
                  </strong>
                </div>
                <span className="mt-1 inline-block rounded-md bg-panel-elev border border-panel-border px-2 py-0.5 font-mono text-xs font-bold text-brand">
                  {bucket.liters.toLocaleString("pt-BR")} LTs
                </span>
              </div>
            </button>
          );
        })}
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
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground mb-4">
        <span>
          {filtered.length} {filtered.length === 1 ? "ordem encontrada" : "ordens encontradas"}
        </span>
        <span className="font-mono font-semibold text-foreground">
          Volume total listado: {filteredFilledVolume.toLocaleString("pt-BR")} LTs
        </span>
      </div>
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
                      {o.produtoCodigo} · {o.lote} ·{" "}
                      <strong className="font-mono text-foreground">
                        {getOrderFilledVolume(o).toLocaleString("pt-BR")} LTs
                      </strong>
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
                    <div className="inline-flex items-center gap-2">
                      <Link
                        className="inline-flex items-center gap-1 text-brand text-xs"
                        to="/orders/$id/report"
                        params={{ id: o.id }}
                      >
                        Abrir
                        <ArrowUpRight size={14} />
                      </Link>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setOrderToDelete(o)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-danger/25 bg-danger/10 text-danger hover:bg-danger/20 transition-colors"
                          title="Excluir ordem (Administrador)"
                          aria-label={`Excluir ordem ${o.code}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {orderToDelete && (
        <div
          className="modal-backdrop backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-history-order-title"
        >
          <div className="modal-card max-w-md border-danger/35 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="section-icon !w-11 !h-11 !bg-danger/10 !border-danger/30 !text-danger shrink-0">
                  <Trash2 size={20} />
                </span>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-danger">
                    Ação exclusiva de Administrador
                  </span>
                  <h2
                    id="delete-history-order-title"
                    className="text-base font-bold text-foreground mt-0.5"
                  >
                    Apagar ordem {orderToDelete.code}?
                  </h2>
                </div>
              </div>
              <button
                type="button"
                className="login-close-btn"
                onClick={() => !deleteBusy && setOrderToDelete(null)}
                aria-label="Fechar"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-3 leading-relaxed">
              Esta ação apagará permanentemente a ordem <strong>{orderToDelete.code}</strong> (placa{" "}
              <strong>{orderToDelete.placa}</strong>) e liberará todos os lacres vinculados a ela.
            </p>
            <div className="flex items-center justify-end gap-2.5 mt-5 pt-4 border-t border-panel-border">
              <button
                type="button"
                className="secondary-button"
                disabled={deleteBusy}
                onClick={() => setOrderToDelete(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="danger-button"
                disabled={deleteBusy}
                onClick={() => void confirmDelete()}
              >
                <Trash2 size={15} />
                {deleteBusy ? "Excluindo…" : "Sim, apagar ordem"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
