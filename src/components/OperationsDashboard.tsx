import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Plus, Search, Monitor, Minimize2, ArrowUpRight } from "lucide-react";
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
export function OperationsDashboard({ embedded = false }: { embedded?: boolean }) {
  const { user, profile, openLogin } = useProfile();
  const [orders, setOrders] = useState<Order[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [query, setQuery] = useState(""),
    [tv, setTv] = useState(false),
    [page, setPage] = useState(0),
    [capacity, setCapacity] = useState(3),
    [updated, setUpdated] = useState("");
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
    const measure = () => setCapacity(Math.max(1, Math.floor((window.innerHeight - 235) / 190)));
    measure();
    const timer = setInterval(() => setPage((p) => p + 1), 12000);
    window.addEventListener("resize", measure);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTv(false);
    };
    window.addEventListener("keydown", escape);
    return () => {
      clearInterval(timer);
      window.removeEventListener("resize", measure);
      window.removeEventListener("keydown", escape);
    };
  }, [tv]);
  const canCreate = !user || ["admin", "lideranca"].includes(profile);
  const filtered = orders.filter((o) =>
    [o.code, o.placa, o.destino, o.produtoCodigo, o.tanque, o.lote].some((v) =>
      v?.toLowerCase().includes(query.toLowerCase()),
    ),
  );
  const blocked = orders.filter((o) => o.status.startsWith("bloqueado")).length;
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
          <span className="eyebrow">CONTROLE DE LACRES</span>
          <h1>Visão geral da operação</h1>
          <p className="text-xs text-muted-foreground mt-2">
            {orders.length} em andamento ·{" "}
            {orders.filter((o) => o.status === "em_carregamento").length} carregando ·{" "}
            <span className={blocked ? "text-warn" : ""}>{blocked} bloqueadas</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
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
      {!tv && (
        <div className="filter-bar">
          <label className="flex items-center gap-3 flex-1">
            <Search size={16} />
            <input
              aria-label="Buscar ordens"
              className="bg-transparent outline-none text-sm w-full"
              placeholder="Buscar placa, ordem, produto, tanque ou destino…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <Link
            to="/history"
            onClick={(e) => {
              if (!user) {
                e.preventDefault();
                openLogin("/history");
              }
            }}
            className="text-brand text-xs"
          >
            Histórico e relatórios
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
                className={`phase-column ${i === 8 ? "phase-blocked" : ""}`}
                key={phase.name}
              >
                <header>
                  <span className="phase-number">{i === 8 ? "!" : i + 1}</span>
                  <h2>{phase.name}</h2>
                  <span className="phase-count">{items.length}</span>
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
                      className="operation-card"
                    >
                      <div className="flex justify-between items-center gap-1">
                        <span className="text-[10px] font-mono text-brand">{o.code}</span>
                        <ArrowUpRight size={13} />
                      </div>
                      <h3>{o.placa}</h3>
                      <p className="card-destination" title={o.destino}>
                        {o.destino}
                      </p>
                      <div className="card-material">
                        <strong>{o.produtoCodigo}</strong>
                        <span>
                          {o.tanque} · {Number(o.volumeProgramado).toLocaleString("pt-BR")} L
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2 items-center mt-3">
                        <SealColorBadge color={o.sealColor} />
                        {o.status === "carregamento_pausado" && (
                          <span className="text-warn text-[10px]">● Pausado</span>
                        )}
                        {o.status === "em_carregamento" && (
                          <span className="text-success text-[10px]">● Carregando</span>
                        )}
                        {o.status === "liberado_para_carregamento" && (
                          <span className="text-brand text-[10px]">Liberado</span>
                        )}
                      </div>
                      <p className="card-time">
                        {formatDateTime(o.statusChangedAt || o.createdAt)}
                      </p>
                      {o.blockReason && (
                        <p className="text-danger text-xs mt-2 line-clamp-2">{o.blockReason}</p>
                      )}
                      <span className="sr-only">{STATUS_LABELS[o.status]}</span>
                    </Link>
                  ))}
                  {!items.length && <p className="phase-empty">Nenhuma ordem</p>}
                </div>
                {tv && pages > 1 && (
                  <p className="phase-pagination">
                    {current + 1} / {pages} · alterna a cada 12s
                  </p>
                )}
              </section>
            );
          })}
        </div>
      )}
      <div className="dashboard-updated">
        {updated && `Atualizado em ${updated} · atualização automática a cada 10s`}
        {tv && <span>AkzoNobel</span>}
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
