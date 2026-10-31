import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Plus,
  Search,
  Monitor,
  Minimize2,
  ArrowUpRight,
  Clock,
  Activity,
  Truck,
  ShieldAlert,
  CheckCircle2,
  Sun,
  Moon,
  FileBarChart2,
} from "lucide-react";
import { listOrders } from "@/services/api";
import { useProfile } from "@/context/ProfileContext";
import type { Order } from "@/types/domain";
import { STATUS_LABELS } from "@/config/status";
import { formatDateTime } from "@/lib/dates";
import { SealColorBadge } from "./SealColorBadge";

const PHASES = [
  {
    name: "Cadastro",
    statuses: ["rascunho", "aguardando_cadastro_lacres"],
    route: "/orders/$id/seals",
  },
  {
    name: "Conferência",
    statuses: ["aguardando_conferencia_inicial"],
    route: "/orders/$id/verify",
  },
  { name: "Checklist", statuses: ["aguardando_checklist"], route: "/orders/$id/checklist" },
  {
    name: "Lacres inferiores",
    statuses: ["aguardando_lacres_inferiores"],
    route: "/orders/$id/bottom",
  },
  { name: "Liderança", statuses: ["aguardando_lideranca"], route: "/orders/$id/release" },
  {
    name: "Carregamento",
    statuses: ["liberado_para_carregamento", "em_carregamento", "carregamento_pausado"],
    route: "/orders/$id/loading",
  },
  {
    name: "Lacres superiores",
    statuses: ["aguardando_lacres_superiores"],
    route: "/orders/$id/top",
  },
  {
    name: "Motorista e portaria",
    statuses: ["aguardando_motorista", "aguardando_portaria"],
    route: "/orders/$id/gate",
  },
  {
    name: "Bloqueadas",
    statuses: ["bloqueado_divergencia", "bloqueado_checklist"],
    route: "/orders/$id/report",
  },
] as const;

type QuickFilter = "all" | "loading" | "gate" | "blocked";

export function OperationsDashboard({ embedded = false }: { embedded?: boolean }) {
  const { user, profile, openLogin } = useProfile();
  const [orders, setOrders] = useState<Order[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [query, setQuery] = useState(""),
    [quickFilter, setQuickFilter] = useState<QuickFilter>("all"),
    [tv, setTv] = useState(false),
    [page, setPage] = useState(0),
    [capacity, setCapacity] = useState(3),
    [updated, setUpdated] = useState(""),
    [clock, setClock] = useState("");
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
    const onTheme = () => setIsDark(document.documentElement.classList.contains("dark"));
    window.addEventListener("lacres:theme-changed", onTheme);
    return () => window.removeEventListener("lacres:theme-changed", onTheme);
  }, []);

  const toggleTvTheme = () => {
    const next = document.documentElement.classList.contains("dark") ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    setIsDark(next === "dark");
    try {
      localStorage.setItem("lacres.theme", next);
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent("lacres:theme-changed", { detail: next }));
  };

  useEffect(() => {
    let active = true,
      pending = false;
    const load = async () => {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const data = await listOrders(true);
        if (active) {
          setOrders(data.filter((o) => !["finalizado", "cancelado"].includes(o.status)));
          setUpdated(formatDateTime(new Date().toISOString()));
          setError("");
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Falha ao atualizar painel");
      } finally {
        pending = false;
        if (active) setLoading(false);
      }
    };
    void load();
    const timer = setInterval(() => void load(), 10000);
    window.addEventListener("lacres:order-updated", load);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("lacres:order-updated", load);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!tv) return;
    const measure = () => setCapacity(Math.max(1, Math.floor((window.innerHeight - 250) / 195)));
    measure();
    const tickClock = () => {
      setClock(
        new Date().toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );
    };
    tickClock();
    const clockTimer = setInterval(tickClock, 1000);
    const timer = setInterval(() => setPage((p) => p + 1), 12000);
    window.addEventListener("resize", measure);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTv(false);
    };
    window.addEventListener("keydown", escape);
    return () => {
      clearInterval(clockTimer);
      clearInterval(timer);
      window.removeEventListener("resize", measure);
      window.removeEventListener("keydown", escape);
    };
  }, [tv]);

  const canCreate = !user || ["admin", "lideranca"].includes(profile);

  const loadingCount = orders.filter((o) =>
    ["liberado_para_carregamento", "em_carregamento", "carregamento_pausado"].includes(o.status),
  ).length;
  const gateCount = orders.filter((o) =>
    ["aguardando_conferencia_inicial", "aguardando_motorista", "aguardando_portaria"].includes(
      o.status,
    ),
  ).length;
  const blocked = orders.filter((o) => o.status.startsWith("bloqueado")).length;

  const filtered = orders.filter((o) => {
    const matchesSearch = [o.code, o.placa, o.destino, o.produtoCodigo, o.tanque, o.lote].some(
      (v) => v?.toLowerCase().includes(query.toLowerCase()),
    );
    if (!matchesSearch) return false;
    if (tv || quickFilter === "all") return true;
    if (quickFilter === "loading") {
      return ["liberado_para_carregamento", "em_carregamento", "carregamento_pausado"].includes(
        o.status,
      );
    }
    if (quickFilter === "gate") {
      return [
        "aguardando_conferencia_inicial",
        "aguardando_motorista",
        "aguardando_portaria",
      ].includes(o.status);
    }
    if (quickFilter === "blocked") {
      return o.status.startsWith("bloqueado");
    }
    return true;
  });

  const createClick = (e: React.MouseEvent) => {
    if (!user) {
      e.preventDefault();
      openLogin("/orders/new");
    }
  };

  return (
    <div className={`operations-dashboard ${tv ? "tv-dashboard" : ""}`} data-tv={tv}>
      <div className="dashboard-heading">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="eyebrow">CONTROLE DE LACRES</span>
            {tv && (
              <span className="tv-live-pill">
                <span className="tv-live-dot" /> MONITORAMENTO AO VIVO
              </span>
            )}
          </div>
          <h1>Visão geral da operação</h1>
          {!tv && (
            <p className="text-xs text-muted-foreground mt-1.5">
              Acompanhamento em tempo real das 9 etapas de validação e carregamento de carretas-tanque.
            </p>
          )}
        </div>

        <div className="dashboard-heading-actions">
          {tv && (
            <div className="tv-metrics-strip">
              <div className="tv-metric-chip">
                <Activity size={15} className="text-brand" />
                <span>Ativas</span>
                <strong>{orders.length}</strong>
              </div>
              <div className="tv-metric-chip">
                <Truck size={15} className="text-success" />
                <span>Carregamento</span>
                <strong>{loadingCount}</strong>
              </div>
              <div className="tv-metric-chip">
                <CheckCircle2 size={15} className="text-brand" />
                <span>Portaria</span>
                <strong>{gateCount}</strong>
              </div>
              <div className={`tv-metric-chip ${blocked ? "is-alert" : ""}`}>
                <ShieldAlert size={15} className={blocked ? "text-danger" : "text-muted-foreground"} />
                <span>Bloqueadas</span>
                <strong>{blocked}</strong>
              </div>
              {clock && (
                <div className="tv-clock-pill" aria-label="Horário atual">
                  <Clock size={15} className="text-brand" />
                  <span>{clock}</span>
                </div>
              )}
              <button
                type="button"
                onClick={toggleTvTheme}
                className="secondary-button"
                title="Alternar tema Claro / Escuro na TV"
              >
                {isDark ? <Sun size={15} /> : <Moon size={15} />}
                <span>{isDark ? "Claro" : "Escuro"}</span>
              </button>
            </div>
          )}

          {!embedded && (
            <button
              className="secondary-button"
              onClick={() => {
                setTv((v) => !v);
                setPage(0);
              }}
            >
              {tv ? <Minimize2 size={16} /> : <Monitor size={16} />} {tv ? "Sair da TV" : "Modo TV"}
            </button>
          )}
          {!tv && canCreate && (
            <Link to="/orders/new" onClick={createClick} className="primary-button">
              <Plus size={17} />
              Cadastrar ordem
            </Link>
          )}
        </div>
      </div>

      {!tv && !embedded && (
        <div className="kpi-strip">
          <button
            type="button"
            onClick={() => setQuickFilter("all")}
            className={`kpi-card ${quickFilter === "all" ? "is-active" : ""}`}
          >
            <span className="kpi-icon is-brand">
              <Activity size={18} />
            </span>
            <div>
              <span className="kpi-label">Em andamento</span>
              <strong className="kpi-value">{orders.length}</strong>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setQuickFilter(quickFilter === "loading" ? "all" : "loading")}
            className={`kpi-card ${quickFilter === "loading" ? "is-active" : ""}`}
          >
            <span className="kpi-icon is-success">
              <Truck size={18} />
            </span>
            <div>
              <span className="kpi-label">Em carregamento</span>
              <strong className="kpi-value">{loadingCount}</strong>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setQuickFilter(quickFilter === "gate" ? "all" : "gate")}
            className={`kpi-card ${quickFilter === "gate" ? "is-active" : ""}`}
          >
            <span className="kpi-icon is-brand">
              <CheckCircle2 size={18} />
            </span>
            <div>
              <span className="kpi-label">Conferência e Portaria</span>
              <strong className="kpi-value">{gateCount}</strong>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setQuickFilter(quickFilter === "blocked" ? "all" : "blocked")}
            className={`kpi-card ${blocked ? "has-danger" : ""} ${quickFilter === "blocked" ? "is-active" : ""}`}
          >
            <span className={`kpi-icon ${blocked ? "is-danger" : "is-muted"}`}>
              <ShieldAlert size={18} />
            </span>
            <div>
              <span className="kpi-label">Bloqueadas</span>
              <strong className={`kpi-value ${blocked ? "text-danger" : ""}`}>{blocked}</strong>
            </div>
          </button>
        </div>
      )}

      {!tv && (
        <div className="filter-bar">
          <label className="filter-search">
            <Search size={16} className="text-muted-foreground shrink-0" />
            <input
              aria-label="Buscar ordens"
              className="bg-transparent outline-none text-sm w-full"
              placeholder="Buscar placa, ordem, produto, tanque ou destino…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>

          <div className="filter-pills" role="group" aria-label="Filtro rápido de etapas">
            <button
              type="button"
              onClick={() => setQuickFilter("all")}
              className={`filter-pill ${quickFilter === "all" ? "is-active" : ""}`}
            >
              Todas <span>{orders.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setQuickFilter("loading")}
              className={`filter-pill ${quickFilter === "loading" ? "is-active" : ""}`}
            >
              Carregamento <span>{loadingCount}</span>
            </button>
            <button
              type="button"
              onClick={() => setQuickFilter("gate")}
              className={`filter-pill ${quickFilter === "gate" ? "is-active" : ""}`}
            >
              Portaria <span>{gateCount}</span>
            </button>
            <button
              type="button"
              onClick={() => setQuickFilter("blocked")}
              className={`filter-pill ${quickFilter === "blocked" ? "is-active" : ""} ${blocked ? "has-alert" : ""}`}
            >
              Bloqueadas <span>{blocked}</span>
            </button>
          </div>

          <Link
            to="/history"
            onClick={(e) => {
              if (!user) {
                e.preventDefault();
                openLogin("/history");
              }
            }}
            className="filter-history-link"
          >
            <FileBarChart2 size={14} />
            <span>Histórico e relatórios</span>
          </Link>
        </div>
      )}

      {error && (
        <div className="notice text-danger mb-4" role="alert">
          {error} · A atualização será tentada novamente.
        </div>
      )}

      {loading ? (
        <div className="notice">Carregando operação…</div>
      ) : (
        <div className="phase-board">
          {PHASES.map((phase, i) => {
            const items = filtered.filter((o) =>
              (phase.statuses as readonly string[]).includes(o.status),
            );
            const pages = Math.max(1, Math.ceil(items.length / capacity));
            const current = page % pages;
            const visible = tv ? items.slice(current * capacity, (current + 1) * capacity) : items;
            return (
              <section
                className={`phase-column ${i === 8 ? "phase-blocked" : ""} ${items.length > 0 ? "has-items" : ""}`}
                key={phase.name}
              >
                <header>
                  <span className="phase-number">{i === 8 ? "!" : i + 1}</span>
                  <h2>{phase.name}</h2>
                  <span className={`phase-count ${items.length > 0 ? "is-populated" : ""}`}>
                    {items.length}
                  </span>
                </header>
                <div className="phase-cards">
                  {visible.map((o) => (
                    <Link
                      key={o.id}
                      to={phase.route}
                      params={{ id: o.id }}
                      onClick={(e) => {
                        if (!user) {
                          e.preventDefault();
                          openLogin(phase.route.replace("$id", o.id));
                        }
                      }}
                      className={`operation-card ${o.status === "em_carregamento" ? "is-loading-active" : ""} ${o.status.startsWith("bloqueado") ? "is-blocked-card" : ""}`}
                    >
                      <div className="flex justify-between items-center gap-1">
                        <span className="order-code-chip">{o.code}</span>
                        <ArrowUpRight size={14} className="card-arrow" />
                      </div>
                      <h3 className="plate-heading">{o.placa}</h3>
                      <p className="card-destination" title={o.destino}>
                        {o.destino}
                      </p>
                      <div className="card-material">
                        <strong>{o.produtoCodigo}</strong>
                        <span>
                          {o.tanque} · {Number(o.volumeProgramado).toLocaleString("pt-BR")} L
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 items-center mt-2.5">
                        <SealColorBadge color={o.sealColor} />
                        {o.status === "carregamento_pausado" && (
                          <span className="card-status-pill is-warn">● Pausado</span>
                        )}
                        {o.status === "em_carregamento" && (
                          <span className="card-status-pill is-success">● Carregando</span>
                        )}
                        {o.status === "liberado_para_carregamento" && (
                          <span className="card-status-pill is-brand">Liberado</span>
                        )}
                      </div>
                      <p className="card-time">
                        {formatDateTime(o.statusChangedAt || o.createdAt)}
                      </p>
                      {o.blockReason && (
                        <p className="text-danger text-xs font-medium mt-2 line-clamp-2">
                          {o.blockReason}
                        </p>
                      )}
                      <span className="sr-only">{STATUS_LABELS[o.status]}</span>
                    </Link>
                  ))}
                  {!items.length && <p className="phase-empty">Nenhuma ordem</p>}
                </div>
                {tv && pages > 1 && (
                  <p className="phase-pagination">
                    Página {current + 1} de {pages} · alterna a cada 12s
                  </p>
                )}
              </section>
            );
          })}
        </div>
      )}

      <div className="dashboard-updated">
        <span>{updated && `Atualizado em ${updated} · sincronização automática a cada 10s`}</span>
        {tv && <span className="font-semibold text-foreground">AkzoNobel · Controle de Lacres</span>}
      </div>

      {!tv && !embedded && user && canCreate && (
        <Link
          to="/orders/new"
          className="floating-create"
          aria-label="Cadastrar Nova Ordem de Produção"
        >
          <Plus size={26} />
        </Link>
      )}
    </div>
  );
}
