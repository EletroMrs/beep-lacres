import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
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
  LayoutGrid,
  ListFilter,
  Kanban,
  Table2,
  UserCheck,
  Timer,
  History,
  ShieldCheck,
  EyeOff,
  Eye,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { deleteOrder, listOrders } from "@/services/api";
import { useProfile } from "@/context/ProfileContext";
import { useI18n } from "@/context/I18nContext";
import type { Order } from "@/types/domain";
import { STATUS_LABELS } from "@/config/status";
import { computeFilledStats, formatDateTime } from "@/lib/dates";
import { SealColorBadge } from "./SealColorBadge";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog";

const PHASES = [
  {
    id: "cadastro",
    step: 1,
    name: "Cadastro",
    shortName: "Cadastro",
    statuses: ["rascunho", "aguardando_cadastro_lacres"],
    route: "/orders/$id/seals",
  },
  {
    id: "conferencia",
    step: 2,
    name: "Conferência",
    shortName: "Conferência",
    statuses: ["aguardando_conferencia_inicial"],
    route: "/orders/$id/verify",
  },
  {
    id: "checklist",
    step: 3,
    name: "Checklist",
    shortName: "Checklist",
    statuses: ["aguardando_checklist"],
    route: "/orders/$id/checklist",
  },
  {
    id: "inferiores",
    step: 4,
    name: "Lacres inferiores",
    shortName: "Lacres Inf.",
    statuses: ["aguardando_lacres_inferiores"],
    route: "/orders/$id/bottom",
  },
  {
    id: "lideranca",
    step: 5,
    name: "Liderança",
    shortName: "Liderança",
    statuses: ["aguardando_lideranca"],
    route: "/orders/$id/release",
  },
  {
    id: "carregamento",
    step: 6,
    name: "Carregamento",
    shortName: "Carregamento",
    statuses: ["liberado_para_carregamento", "em_carregamento", "carregamento_pausado"],
    route: "/orders/$id/loading",
  },
  {
    id: "superiores",
    step: 7,
    name: "Lacres superiores",
    shortName: "Lacres Sup.",
    statuses: ["aguardando_lacres_superiores"],
    route: "/orders/$id/top",
  },
  {
    id: "portaria",
    step: 8,
    name: "Motorista e portaria",
    shortName: "Portaria",
    statuses: ["aguardando_motorista", "aguardando_portaria"],
    route: "/orders/$id/gate",
  },
  {
    id: "bloqueadas",
    step: 9,
    name: "Bloqueadas",
    shortName: "Bloqueadas",
    statuses: ["bloqueado_divergencia", "bloqueado_checklist"],
    route: "/orders/$id/checklist",
  },
] as const;

type QuickFilter = "all" | "loading" | "gate" | "blocked";
type ViewMode = "board" | "list" | "grid";
type SortMode = "stage" | "elapsed_desc" | "recent_desc" | "plate";

interface OrderTelemetry {
  phaseIndex: number;
  phase: (typeof PHASES)[number];
  stepProgress: number; // 1..8
  activeOperator: string;
  lastActionLabel: string;
  lastStageIso: string;
  lastStageFormatted: string;
  totalElapsedMs: number;
  totalElapsedFormatted: string;
  stageElapsedMs: number;
  stageElapsedFormatted: string;
  isDelayed: boolean;
  expectedCount: number;
  verifiedCount: number;
  appliedCount: number;
  gateCount: number;
  checklistCount: number;
}

function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "0m";
  const totalMin = Math.floor(ms / 60000);
  if (totalMin < 1) return "< 1m";
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `${days}d ${hours}h ${String(mins).padStart(2, "0")}m`;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, "0")}m`;
  return `${mins}m`;
}

function computeOrderTelemetry(order: Order, nowMs: number): OrderTelemetry {
  const foundIndex = PHASES.findIndex((p) =>
    (p.statuses as readonly string[]).includes(order.status),
  );
  const phaseIndex = foundIndex >= 0 ? foundIndex : 0;
  const phase = PHASES[phaseIndex];

  const milestones: { at: string; actor: string; label: string }[] = [];
  const pushMilestone = (at?: string, actor?: string, label?: string) => {
    if (at && actor && actor.trim()) {
      milestones.push({ at, actor: actor.trim(), label: label || "" });
    }
  };

  pushMilestone(order.createdAt, order.createdBy, "Abertura da ordem");

  for (const s of order.expectedSeals || []) {
    pushMilestone(s.createdAt, s.createdBy, "Cadastro de lacres");
  }
  for (const s of order.verifiedSeals || []) {
    pushMilestone(s.verifiedAt, s.verifiedBy, "Conferência inicial");
  }
  for (const r of order.checklist?.responses || []) {
    pushMilestone(r.answeredAt, r.answeredBy, "Checklist");
  }
  if (order.checklist?.approvedAt) {
    pushMilestone(order.checklist.approvedAt, order.checklist.approvedBy, "Checklist concluído");
  }
  for (const s of order.appliedSeals || []) {
    pushMilestone(
      s.appliedAt,
      s.appliedBy,
      s.stage === "inferior" ? "Lacres inferiores" : "Lacres superiores",
    );
  }
  if (order.release?.releasedAt) {
    pushMilestone(order.release.releasedAt, order.release.leaderName, "Liberação liderança");
  }
  if (order.loading?.startedAt) {
    pushMilestone(order.loading.startedAt, order.loading.startedBy, "Início do carregamento");
  }
  for (const ev of order.loading?.events || []) {
    const evLabel =
      ev.type === "inicio"
        ? "Carregando"
        : ev.type === "pausa"
          ? "Carregamento pausado"
          : ev.type === "retomada"
            ? "Carregamento retomado"
            : "Carregamento finalizado";
    pushMilestone(ev.at, ev.user, evLabel);
  }
  if (order.loading?.finishedAt) {
    pushMilestone(order.loading.finishedAt, order.loading.finishedBy, "Fim do carregamento");
  }
  if (order.driver?.recordedAt) {
    pushMilestone(order.driver.recordedAt, order.driver.recordedBy, "Assinatura motorista");
  }
  for (const g of order.gateChecks || []) {
    pushMilestone(g.checkedAt, g.checkedBy, "Conferência portaria");
  }

  milestones.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  const latest = milestones[0];

  const activeOperator =
    latest?.actor ||
    order.loading?.startedBy ||
    order.release?.leaderName ||
    order.checklist?.approvedBy ||
    order.createdBy ||
    "Aguardando operador";

  const lastActionLabel = latest?.label || STATUS_LABELS[order.status];
  const lastStageIso = order.statusChangedAt || latest?.at || order.updatedAt || order.createdAt;
  const lastStageFormatted = formatDateTime(lastStageIso);

  const createdMs = new Date(order.createdAt).getTime();
  const stageStartMs = new Date(lastStageIso).getTime();

  const totalElapsedMs = Math.max(0, nowMs - (Number.isFinite(createdMs) ? createdMs : nowMs));
  const stageElapsedMs = Math.max(
    0,
    nowMs - (Number.isFinite(stageStartMs) ? stageStartMs : nowMs),
  );

  // Alerta de atenção se está bloqueada ou parada há mais de 90 minutos na mesma etapa
  const isDelayed = order.status.startsWith("bloqueado") || stageElapsedMs > 90 * 60 * 1000;

  const stepProgress = phaseIndex === 8 ? 4 : Math.min(8, phaseIndex + 1);

  return {
    phaseIndex,
    phase,
    stepProgress,
    activeOperator,
    lastActionLabel,
    lastStageIso,
    lastStageFormatted,
    totalElapsedMs,
    totalElapsedFormatted: formatDurationMs(totalElapsedMs),
    stageElapsedMs,
    stageElapsedFormatted: formatDurationMs(stageElapsedMs),
    isDelayed,
    expectedCount: order.expectedSeals?.length || 0,
    verifiedCount: order.verifiedSeals?.length || 0,
    appliedCount: order.appliedSeals?.length || 0,
    gateCount: order.gateChecks?.length || 0,
    checklistCount: order.checklist?.responses?.length || 0,
  };
}

export function OperationsDashboard({ embedded = false }: { embedded?: boolean }) {
  const { user, profile, openLogin } = useProfile();
  const { t, getStatusLabel, getPhaseName } = useI18n();
  const [orders, setOrders] = useState<Order[]>([]),
    [allOrders, setAllOrders] = useState<Order[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [query, setQuery] = useState(""),
    [quickFilter, setQuickFilter] = useState<QuickFilter>("all"),
    [selectedPhaseId, setSelectedPhaseId] = useState<string | null>(null),
    [viewMode, setViewMode] = useState<ViewMode>("board"),
    [sortMode, setSortMode] = useState<SortMode>("stage"),
    [hideEmptyPhases, setHideEmptyPhases] = useState(false),
    [tv, setTv] = useState(false),
    [page, setPage] = useState(0),
    [capacity, setCapacity] = useState(3),
    [updated, setUpdated] = useState(""),
    [clock, setClock] = useState(""),
    [nowMs, setNowMs] = useState(() => Date.now());
  const [isDark, setIsDark] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const isAdmin = profile === "admin";

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
    const onTheme = () => setIsDark(document.documentElement.classList.contains("dark"));
    window.addEventListener("lacres:theme-changed", onTheme);
    try {
      const savedView = localStorage.getItem("lacres.overview.view") as ViewMode | null;
      if (savedView && ["board", "list", "grid"].includes(savedView)) {
        setViewMode(savedView);
      }
      const savedHideEmpty = localStorage.getItem("lacres.overview.hideEmpty");
      if (savedHideEmpty === "true") setHideEmptyPhases(true);
    } catch {
      // ignore
    }
    return () => window.removeEventListener("lacres:theme-changed", onTheme);
  }, []);

  // Atualiza cronômetros de tempo rodando a cada 15 segundos
  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(interval);
  }, []);

  const changeViewMode = (next: ViewMode) => {
    setViewMode(next);
    try {
      localStorage.setItem("lacres.overview.view", next);
    } catch {
      // ignore
    }
  };

  const toggleHideEmpty = () => {
    setHideEmptyPhases((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("lacres.overview.hideEmpty", String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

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
        const data = await listOrders(false);
        if (active) {
          setAllOrders(data);
          setOrders(data.filter((o) => !["finalizado", "cancelado"].includes(o.status)));
          setNowMs(Date.now());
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
    if (window.matchMedia("(max-width: 1023px)").matches) {
      setTv(false);
      return;
    }
    const measure = () => {
      if (window.matchMedia("(max-width: 1023px)").matches) {
        setTv(false);
        return;
      }
      setCapacity(Math.max(1, Math.floor((window.innerHeight - 250) / 215)));
    };
    measure();
    const tickClock = () => {
      setClock(
        new Date().toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );
      setNowMs(Date.now());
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

  const enrichedOrders = useMemo(
    () => orders.map((order) => ({ order, telemetry: computeOrderTelemetry(order, nowMs) })),
    [orders, nowMs],
  );

  const filledStats = useMemo(
    () => computeFilledStats(allOrders, new Date(nowMs)),
    [allOrders, nowMs],
  );

  const loadingCount = orders.filter((o) =>
    ["liberado_para_carregamento", "em_carregamento", "carregamento_pausado"].includes(o.status),
  ).length;
  const gateCount = orders.filter((o) =>
    ["aguardando_conferencia_inicial", "aguardando_motorista", "aguardando_portaria"].includes(
      o.status,
    ),
  ).length;
  const blocked = orders.filter((o) => o.status.startsWith("bloqueado")).length;

  const filteredEnriched = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = enrichedOrders.filter(({ order: o, telemetry }) => {
      const matchesSearch =
        !q ||
        [
          o.code,
          o.placa,
          o.destino,
          o.transportadora,
          o.produtoCodigo,
          o.produtoDescricao,
          o.tanque,
          o.lote,
          telemetry.activeOperator,
          telemetry.phase.name,
        ].some((v) => v?.toLowerCase().includes(q));
      if (!matchesSearch) return false;
      if (tv) return true;
      if (selectedPhaseId && telemetry.phase.id !== selectedPhaseId) return false;
      if (quickFilter === "all") return true;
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

    list.sort((a, b) => {
      if (sortMode === "elapsed_desc") {
        return b.telemetry.totalElapsedMs - a.telemetry.totalElapsedMs;
      }
      if (sortMode === "recent_desc") {
        return (
          new Date(b.telemetry.lastStageIso).getTime() -
          new Date(a.telemetry.lastStageIso).getTime()
        );
      }
      if (sortMode === "plate") {
        return a.order.placa.localeCompare(b.order.placa);
      }
      // default: stage order, then longest stage wait first
      if (a.telemetry.phaseIndex !== b.telemetry.phaseIndex) {
        return a.telemetry.phaseIndex - b.telemetry.phaseIndex;
      }
      return b.telemetry.stageElapsedMs - a.telemetry.stageElapsedMs;
    });

    return list;
  }, [enrichedOrders, query, tv, selectedPhaseId, quickFilter, sortMode]);

  const phaseCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of PHASES) {
      map[p.id] = orders.filter((o) => (p.statuses as readonly string[]).includes(o.status)).length;
    }
    return map;
  }, [orders]);

  const createClick = (e: React.MouseEvent) => {
    if (!user) {
      e.preventDefault();
      openLogin("/orders/new");
    }
  };

  const confirmDeleteOrder = async () => {
    if (!orderToDelete) return;
    setDeleteBusy(true);
    try {
      await deleteOrder(orderToDelete.id);
      setOrders((prev) => prev.filter((item) => item.id !== orderToDelete.id));
      setAllOrders((prev) => prev.filter((item) => item.id !== orderToDelete.id));
      toast.success(`Ordem ${orderToDelete.code} excluída com sucesso.`);
      setOrderToDelete(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir a ordem.");
    } finally {
      setDeleteBusy(false);
    }
  };

  const renderOperationCard = (
    o: Order,
    telemetry: OrderTelemetry,
    route: string,
    showPhaseBadge = false,
  ) => (
    <Link
      key={o.id}
      to={route}
      params={{ id: o.id }}
      onClick={(e) => {
        if (!user) {
          e.preventDefault();
          openLogin(route.replace("$id", o.id));
        }
      }}
      className={`operation-card ${o.status === "em_carregamento" ? "is-loading-active" : ""} ${o.status.startsWith("bloqueado") ? "is-blocked-card" : ""}`}
    >
      {/* Topo: Etapa/Status + Cor do Lacre + Cronômetro Total + Excluir (Admin) */}
      <div className="flex justify-between items-center gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          {showPhaseBadge && (
            <span className={`card-phase-pill ${telemetry.phaseIndex === 8 ? "is-danger" : ""}`}>
              {telemetry.phaseIndex === 8
                ? "Bloqueada"
                : `Etapa ${telemetry.phase.step}/8 · ${telemetry.phase.shortName}`}
            </span>
          )}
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
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`card-elapsed-badge shrink-0 ${telemetry.isDelayed ? "is-delayed" : ""}`}
            title={`Tempo total em operação: ${telemetry.totalElapsedFormatted} · Na etapa atual: ${telemetry.stageElapsedFormatted}`}
          >
            <Timer size={11} />
            {telemetry.totalElapsedFormatted}
          </span>
          {isAdmin && !tv && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setOrderToDelete(o);
              }}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-danger/25 bg-danger/10 text-danger hover:bg-danger/20 transition-colors"
              title="Excluir ordem (Administrador)"
              aria-label={`Excluir ordem ${o.code}`}
            >
              <Trash2 size={12} />
            </button>
          )}
        </div>
      </div>

      {/* INFORMAÇÃO PRINCIPAL: Código do Material + Lote, Volume e TQ */}
      <div className="card-primary-hero">
        <div className="flex items-baseline justify-between gap-2">
          <h3
            className="card-material-heading"
            title={`${o.produtoCodigo} — ${o.produtoDescricao}`}
          >
            {o.produtoCodigo}
          </h3>
          {o.produtoDescricao && (
            <span className="card-material-desc truncate" title={o.produtoDescricao}>
              {o.produtoDescricao}
            </span>
          )}
        </div>

        <div className="card-primary-specs">
          <div className="card-spec-box">
            <span className="card-spec-label">{t("batch")}</span>
            <strong className="card-spec-value truncate" title={o.lote}>
              {o.lote || "—"}
            </strong>
          </div>
          <div className="card-spec-box">
            <span className="card-spec-label">{t("volume")}</span>
            <strong className="card-spec-value">
              {Number(o.volumeProgramado).toLocaleString("pt-BR")} L
            </strong>
          </div>
          <div className="card-spec-box">
            <span className="card-spec-label">{t("tank")}</span>
            <strong className="card-spec-value truncate" title={`Tanque ${o.tanque}`}>
              {o.tanque}
            </strong>
          </div>
        </div>
      </div>

      {/* INFORMAÇÃO SECUNDÁRIA: Destino, Placa e Código gerado pelo sistema */}
      <div className="card-secondary-meta">
        <div
          className="card-secondary-destination"
          title={`${o.destino}${o.transportadora ? ` · ${o.transportadora}` : ""}`}
        >
          <span className="text-muted-foreground">{t("destination")}:</span>{" "}
          <strong className="text-foreground font-semibold">{o.destino}</strong>
          {o.transportadora ? (
            <span className="text-muted-foreground"> · {o.transportadora}</span>
          ) : null}
        </div>
        <div className="card-secondary-ids">
          <span className="card-plate-tag" title="Placa da carreta">
            {t("plate")} <strong>{o.placa}</strong>
          </span>
          <span className="order-code-chip" title="Código da ordem gerado pelo sistema">
            {o.code}
          </span>
        </div>
      </div>

      {/* Barra visual de progresso das 8 etapas + Contagem de Lacres */}
      {!tv && (
        <div className="card-progress-block">
          <div className="card-progress-segments" aria-hidden="true">
            {Array.from({ length: 8 }).map((_, idx) => {
              const stepNum = idx + 1;
              const isDone = telemetry.phaseIndex !== 8 && stepNum < telemetry.stepProgress;
              const isCurrent = telemetry.phaseIndex !== 8 && stepNum === telemetry.stepProgress;
              const isBlockedStep =
                telemetry.phaseIndex === 8 && stepNum === telemetry.stepProgress;
              return (
                <span
                  key={stepNum}
                  className={`progress-seg ${isDone ? "is-done" : ""} ${isCurrent ? "is-current" : ""} ${isBlockedStep ? "is-blocked" : ""}`}
                />
              );
            })}
          </div>
          <div className="card-seal-counters">
            <span>Lacres: {telemetry.expectedCount}/6</span>
            <span>·</span>
            <span>Aplic.: {telemetry.appliedCount}/6</span>
            {telemetry.checklistCount > 0 && (
              <>
                <span>·</span>
                <span>Check: {telemetry.checklistCount}/12</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* BLOCO DE RASTREABILIDADE EM TEMPO REAL: Operador, Último Estágio e Tempo na Etapa */}
      <div className="card-trace-box">
        <div
          className="card-trace-row"
          title={`Operador atuando / último registro: ${telemetry.activeOperator}`}
        >
          <UserCheck size={12} className="text-brand shrink-0" />
          <span className="text-muted-foreground">{t("operator")}:</span>
          <strong className="truncate text-foreground">{telemetry.activeOperator}</strong>
        </div>
        <div
          className="card-trace-row"
          title={`Data e hora do último registro de estágio (${telemetry.lastActionLabel})`}
        >
          <History size={12} className="text-muted-foreground shrink-0" />
          <span className="text-muted-foreground">{t("lastStage")}:</span>
          <span className="font-mono text-[10.5px] text-foreground truncate">
            {telemetry.lastStageFormatted}
          </span>
        </div>
        <div className="card-trace-row">
          <Clock size={12} className="text-muted-foreground shrink-0" />
          <span className="text-muted-foreground">{t("inStage")}:</span>
          <span
            className={`font-mono text-[10.5px] font-semibold ${telemetry.isDelayed ? "text-warn" : "text-foreground"}`}
          >
            {telemetry.stageElapsedFormatted}
          </span>
          <span className="ml-auto text-[10px] text-muted-foreground truncate">
            ({telemetry.lastActionLabel})
          </span>
        </div>
      </div>

      {o.blockReason && (
        <p className="text-danger text-xs font-medium mt-2 line-clamp-2">{o.blockReason}</p>
      )}
      <span className="sr-only">{STATUS_LABELS[o.status]}</span>
    </Link>
  );

  return (
    <div className={`operations-dashboard ${tv ? "tv-dashboard" : ""}`} data-tv={tv}>
      <div className="dashboard-heading">
        <div>
          <h1>{t("dashboardTitle")}</h1>
        </div>

        <div className="dashboard-heading-actions">
          {tv && (
            <div className="tv-metrics-strip">
              <div className="tv-metric-chip">
                <Activity size={15} className="text-brand" />
                <span>{t("activeOrders")}</span>
                <strong>{orders.length}</strong>
              </div>
              <div className="tv-metric-chip">
                <Truck size={15} className="text-success" />
                <span>{t("inLoading")}</span>
                <strong>{loadingCount}</strong>
              </div>
              <div className="tv-metric-chip">
                <CheckCircle2 size={15} className="text-brand" />
                <span>{t("gateInspection")}</span>
                <strong>{gateCount}</strong>
              </div>
              <div className={`tv-metric-chip ${blocked ? "is-alert" : ""}`}>
                <ShieldAlert
                  size={15}
                  className={blocked ? "text-danger" : "text-muted-foreground"}
                />
                <span>{t("blocked")}</span>
                <strong>{blocked}</strong>
              </div>
              <div className="tv-metric-chip">
                <Truck size={15} className="text-brand" />
                <span>{t("filledToday")}</span>
                <strong>
                  {filledStats.day.count} ({filledStats.day.liters.toLocaleString("pt-BR")} LTs)
                </strong>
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
                title={isDark ? t("switchThemeLight") : t("switchThemeDark")}
              >
                {isDark ? <Sun size={15} /> : <Moon size={15} />}
                <span>{isDark ? t("themeLight") : t("themeDark")}</span>
              </button>
            </div>
          )}

          {!embedded && (
            <button
              className="secondary-button tv-mode-toggle-btn"
              onClick={() => {
                setTv((v) => !v);
                setPage(0);
              }}
            >
              {tv ? <Minimize2 size={16} /> : <Monitor size={16} />}{" "}
              {tv ? t("exitTv") : t("tvMode")}
            </button>
          )}
          {!tv && canCreate && (
            <Link
              to="/orders/new"
              onClick={createClick}
              className="primary-button create-order-btn"
            >
              <Plus size={17} />
              {t("newOrder")}
            </Link>
          )}
        </div>
      </div>
      {/* KPI STRIP */}
      {!tv && !embedded && (
        <div className="kpi-strip">
          <button
            type="button"
            onClick={() => {
              setQuickFilter("all");
              setSelectedPhaseId(null);
            }}
            className={`kpi-card ${quickFilter === "all" && !selectedPhaseId ? "is-active" : ""}`}
          >
            <span className="kpi-icon is-brand">
              <Activity size={18} />
            </span>
            <div>
              <span className="kpi-label">{t("activeOrders")}</span>
              <strong className="kpi-value">{orders.length}</strong>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedPhaseId(null);
              setQuickFilter(quickFilter === "loading" ? "all" : "loading");
            }}
            className={`kpi-card ${quickFilter === "loading" ? "is-active" : ""}`}
          >
            <span className="kpi-icon is-success">
              <Truck size={18} />
            </span>
            <div>
              <span className="kpi-label">{t("inLoading")}</span>
              <strong className="kpi-value">{loadingCount}</strong>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedPhaseId(null);
              setQuickFilter(quickFilter === "gate" ? "all" : "gate");
            }}
            className={`kpi-card ${quickFilter === "gate" ? "is-active" : ""}`}
          >
            <span className="kpi-icon is-brand">
              <CheckCircle2 size={18} />
            </span>
            <div>
              <span className="kpi-label">{t("gateInspection")}</span>
              <strong className="kpi-value">{gateCount}</strong>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedPhaseId(null);
              setQuickFilter(quickFilter === "blocked" ? "all" : "blocked");
            }}
            className={`kpi-card ${blocked ? "has-danger" : ""} ${quickFilter === "blocked" ? "is-active" : ""}`}
          >
            <span className={`kpi-icon ${blocked ? "is-danger" : "is-muted"}`}>
              <ShieldAlert size={18} />
            </span>
            <div>
              <span className="kpi-label">{t("blocked")}</span>
              <strong className={`kpi-value ${blocked ? "text-danger" : ""}`}>{blocked}</strong>
            </div>
          </button>

          <Link
            to="/history"
            onClick={(e) => {
              if (!user) {
                e.preventDefault();
                openLogin("/history");
              }
            }}
            className="kpi-card kpi-card-filled"
            title={`Envasadas — Dia: ${filledStats.day.count} (${filledStats.day.liters.toLocaleString("pt-BR")} LTs) | Semana: ${filledStats.week.count} (${filledStats.week.liters.toLocaleString("pt-BR")} LTs) | Mês: ${filledStats.month.count} (${filledStats.month.liters.toLocaleString("pt-BR")} LTs) | Ano: ${filledStats.year.count} (${filledStats.year.liters.toLocaleString("pt-BR")} LTs)`}
          >
            <span className="kpi-icon is-success">
              <FileBarChart2 size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <span className="kpi-label">{t("filledToday")}</span>
              <div className="flex items-baseline gap-2 flex-wrap">
                <strong className="kpi-value">{filledStats.day.count}</strong>
                <span className="text-xs font-mono font-bold text-success">
                  {filledStats.day.liters.toLocaleString("pt-BR")} LTs
                </span>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] font-mono text-muted-foreground">
                <span>Sem: {filledStats.week.count}</span>
                <span>·</span>
                <span>Mês: {filledStats.month.count}</span>
                <span>·</span>
                <span>Ano: {filledStats.year.count}</span>
              </div>
            </div>
          </Link>
        </div>
      )}
      {/* PIPELINE RIBBON DE 9 ETAPAS (FILTRO RÁPIDO POR ESTÁGIO) */}
      {!tv && !embedded && (
        <div className="pipeline-ribbon" role="region" aria-label="Fluxo de etapas da operação">
          {PHASES.map((p, idx) => {
            const count = phaseCounts[p.id] || 0;
            const active = selectedPhaseId === p.id;
            const isBlocked = idx === 8;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelectedPhaseId(active ? null : p.id);
                  setQuickFilter("all");
                }}
                className={`pipeline-step-chip ${active ? "is-selected" : ""} ${count > 0 ? "has-orders" : ""} ${isBlocked && count > 0 ? "is-blocked" : ""}`}
              >
                <span className="pipeline-step-num">{isBlocked ? "!" : p.step}</span>
                <span className="pipeline-step-name">{getPhaseName(p.id)}</span>
                <strong className="pipeline-step-count">{count}</strong>
              </button>
            );
          })}
        </div>
      )}
      {/* BARRA DE CONTROLE: BUSCA, FILTROS, ORDENAÇÃO E ALTERNADOR DE VISÃO (LISTA / QUADRO / GRADE) */}
      {!tv && (
        <div className="filter-bar">
          <label className="filter-search">
            <Search size={16} className="text-muted-foreground shrink-0" />
            <input
              aria-label="Buscar ordens"
              className="bg-transparent outline-none text-sm w-full"
              placeholder={t("searchPlaceholder")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>

          <div className="filter-controls-group">
            {/* Seletor de Ordenação */}
            <label className="overview-sort-select" title="Ordenar ordens por">
              <ListFilter size={13} className="text-muted-foreground shrink-0" />
              <select
                aria-label="Ordenar ordens"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
              >
                <option value="stage">{t("sortCurrentStage")}</option>
                <option value="elapsed_desc">{t("sortLongestRunning")}</option>
                <option value="recent_desc">{t("sortNewest")}</option>
                <option value="plate">{t("plate")} (A–Z)</option>
              </select>
            </label>

            {/* Botão Ocultar Etapas Vazias (Quando no modo Quadro) */}
            {viewMode === "board" && (
              <button
                type="button"
                onClick={toggleHideEmpty}
                className={`overview-toggle-empty ${hideEmptyPhases ? "is-active" : ""}`}
                title="Ocultar colunas sem ordens para ampliar as etapas em andamento"
              >
                {hideEmptyPhases ? <Eye size={14} /> : <EyeOff size={14} />}
                <span className="hidden xl:inline">
                  {hideEmptyPhases ? t("showEmpty") : t("hideEmpty")}
                </span>
              </button>
            )}

            {/* Alternador de Modo de Visualização */}
            <div className="overview-view-switcher" role="group" aria-label="Modo de visualização">
              <button
                type="button"
                onClick={() => changeViewMode("list")}
                className={`view-switch-btn ${viewMode === "list" ? "is-active" : ""}`}
                title={t("viewList")}
              >
                <Table2 size={14} />
                <span>{t("viewList")}</span>
              </button>
              <button
                type="button"
                onClick={() => changeViewMode("board")}
                className={`view-switch-btn ${viewMode === "board" ? "is-active" : ""}`}
                title={t("viewPhases")}
              >
                <Kanban size={14} />
                <span>{t("viewPhases")}</span>
              </button>
              <button
                type="button"
                onClick={() => changeViewMode("grid")}
                className={`view-switch-btn ${viewMode === "grid" ? "is-active" : ""}`}
                title={t("viewCards")}
              >
                <LayoutGrid size={14} />
                <span>{t("viewCards")}</span>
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
              <span className="hidden sm:inline">{t("navReports")}</span>
            </Link>
          </div>
        </div>
      )}
      {error && (
        <div className="notice text-danger mb-4" role="alert">
          {error} · A atualização será tentada novamente.
        </div>
      )}
      {loading ? (
        <div className="notice">{t("loadingOp")}</div>
      ) : !tv && viewMode === "list" ? (
        /* =====================================================================
           MODO 1: LISTA OPERACIONAL DE ALTA DENSIDADE (10–30+ ORDENS SIMULTÂNEAS)
           ===================================================================== */
        filteredEnriched.length === 0 ? (
          <div className="empty-state">
            <ShieldCheck size={30} className="text-brand mb-3" />
            <h2 className="font-semibold">{t("noActiveOrders")}</h2>
            <p>{t("noActiveOrdersDesc")}</p>
          </div>
        ) : (
          <div className="live-ops-table-wrap">
            <table className="live-ops-table">
              <thead>
                <tr>
                  <th>{t("materialBatchVolumeTQ")}</th>
                  <th>{t("destPlateOrder")}</th>
                  <th>{t("currentStageProgress")}</th>
                  <th>{t("operatorOnOrder")}</th>
                  <th>{t("lastStageRecord")}</th>
                  <th>{t("runningTime")}</th>
                  <th className="text-right">{t("action")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredEnriched.map(({ order: o, telemetry }) => (
                  <tr
                    key={o.id}
                    className={`${o.status === "em_carregamento" ? "is-row-loading" : ""} ${o.status.startsWith("bloqueado") ? "is-row-blocked" : ""}`}
                  >
                    <td>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <strong className="font-display text-base font-extrabold tracking-wide text-foreground">
                            {o.produtoCodigo}
                          </strong>
                          {o.produtoDescricao && (
                            <span className="text-xs text-muted-foreground truncate max-w-40">
                              {o.produtoDescricao}
                            </span>
                          )}
                          <SealColorBadge color={o.sealColor} />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                          <span className="px-1.5 py-0.5 rounded bg-panel-elev border border-panel-border font-semibold text-foreground">
                            {t("batch")}: {o.lote || "—"}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-panel-elev border border-panel-border font-semibold text-foreground">
                            {Number(o.volumeProgramado).toLocaleString("pt-BR")} L
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-panel-elev border border-panel-border font-semibold text-brand">
                            {t("tank")} {o.tanque}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs font-semibold text-foreground truncate max-w-52">
                          {o.destino}
                          {o.transportadora ? (
                            <span className="font-normal text-muted-foreground">
                              {" "}
                              · {o.transportadora}
                            </span>
                          ) : null}
                        </span>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="font-mono text-xs font-bold text-foreground">
                            {t("plate")} {o.placa}
                          </span>
                          <span className="order-code-chip">{o.code}</span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <div className="flex flex-col gap-1.5 min-w-44">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`card-phase-pill ${telemetry.phaseIndex === 8 ? "is-danger" : ""}`}
                          >
                            {telemetry.phaseIndex === 8
                              ? "! Bloqueada"
                              : `${telemetry.phase.step}/8 · ${getPhaseName(telemetry.phase.id)}`}
                          </span>
                          {o.status === "em_carregamento" && (
                            <span className="card-status-pill is-success">● Carregando</span>
                          )}
                          {o.status === "carregamento_pausado" && (
                            <span className="card-status-pill is-warn">● Pausado</span>
                          )}
                        </div>
                        <div className="card-progress-segments max-w-48" aria-hidden="true">
                          {Array.from({ length: 8 }).map((_, idx) => {
                            const stepNum = idx + 1;
                            const isDone =
                              telemetry.phaseIndex !== 8 && stepNum < telemetry.stepProgress;
                            const isCurrent =
                              telemetry.phaseIndex !== 8 && stepNum === telemetry.stepProgress;
                            const isBlockedStep =
                              telemetry.phaseIndex === 8 && stepNum === telemetry.stepProgress;
                            return (
                              <span
                                key={stepNum}
                                className={`progress-seg ${isDone ? "is-done" : ""} ${isCurrent ? "is-current" : ""} ${isBlockedStep ? "is-blocked" : ""}`}
                              />
                            );
                          })}
                        </div>
                        <span className="text-[10.5px] font-mono text-muted-foreground">
                          {t("lacresCad")}: {telemetry.expectedCount}/6 · {t("lacresConf")}:{" "}
                          {telemetry.verifiedCount}
                          /6 · {t("lacresApl")}: {telemetry.appliedCount}/6
                        </span>
                      </div>
                    </td>

                    <td>
                      <div className="flex items-center gap-2.5">
                        <span className="operator-mini-avatar">
                          {telemetry.activeOperator.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <strong className="block text-xs font-bold text-foreground truncate max-w-36">
                            {telemetry.activeOperator}
                          </strong>
                          <span className="block text-[11px] text-muted-foreground truncate max-w-36">
                            {telemetry.lastActionLabel}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono text-xs font-semibold text-foreground">
                          {telemetry.lastStageFormatted}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {t("openingDate")}: {formatDateTime(o.createdAt)}
                        </span>
                      </div>
                    </td>

                    <td>
                      <div className="flex flex-col gap-1">
                        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-foreground">
                          <Timer size={13} className="text-brand" />
                          {t("total")}: {telemetry.totalElapsedFormatted}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${telemetry.isDelayed ? "text-warn" : "text-muted-foreground"}`}
                        >
                          {t("inStage")}: {telemetry.stageElapsedFormatted}
                        </span>
                      </div>
                    </td>

                    <td className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Link
                          to={telemetry.phase.route}
                          params={{ id: o.id }}
                          onClick={(e) => {
                            if (!user) {
                              e.preventDefault();
                              openLogin(telemetry.phase.route.replace("$id", o.id));
                            }
                          }}
                          className="secondary-button !py-1.5 !px-3 text-xs"
                        >
                          <span>{t("open")}</span>
                          <ArrowUpRight size={13} />
                        </Link>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setOrderToDelete(o)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-danger/25 bg-danger/10 text-danger hover:bg-danger/20 transition-colors"
                            title="Excluir ordem (Administrador)"
                            aria-label={`Excluir ordem ${o.code}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : !tv && viewMode === "grid" ? (
        /* =====================================================================
           MODO 2: GRADE COMPACTA DE CARDS (TODOS OS CARDS ATIVOS LADO A LADO)
           ===================================================================== */
        filteredEnriched.length === 0 ? (
          <div className="empty-state">
            <ShieldCheck size={30} className="text-brand mb-3" />
            <h2 className="font-semibold">{t("noActiveOrders")}</h2>
            <p>{t("noActiveOrdersDesc")}</p>
          </div>
        ) : (
          <div className="compact-orders-grid">
            {filteredEnriched.map(({ order: o, telemetry }) =>
              renderOperationCard(o, telemetry, telemetry.phase.route, true),
            )}
          </div>
        )
      ) : (
        /* =====================================================================
           MODO 3: QUADRO DE ETAPAS (PIPELINE KANBAN + MODO TV)
           ===================================================================== */
        <div className={`phase-board ${!tv && hideEmptyPhases ? "is-compact-phases" : ""}`}>
          {PHASES.map((phase, i) => {
            const items = filteredEnriched.filter((item) =>
              (phase.statuses as readonly string[]).includes(item.order.status),
            );
            if (!tv && hideEmptyPhases && items.length === 0 && !selectedPhaseId) {
              return null;
            }
            if (!tv && selectedPhaseId && phase.id !== selectedPhaseId) {
              return null;
            }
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
                  <h2>{getPhaseName(phase.id)}</h2>
                  <span className={`phase-count ${items.length > 0 ? "is-populated" : ""}`}>
                    {items.length}
                  </span>
                </header>
                <div className="phase-cards">
                  {visible.map(({ order: o, telemetry }) =>
                    renderOperationCard(o, telemetry, phase.route, false),
                  )}
                  {!items.length && <p className="phase-empty">{t("noOrdersInPhase")}</p>}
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
        <span>{updated && `${t("updatedAt")} ${updated} · ${t("autoSync")}`}</span>
        {tv && (
          <span className="font-semibold text-foreground">AkzoNobel · Planta Santo André</span>
        )}
      </div>
      {orderToDelete && (
        <ConfirmDeleteDialog
          title={`${t("deleteOrderConfirmTitle")} ${orderToDelete.code}?`}
          details={[
            {
              label: `Material / ${t("batch")}`,
              value: `${orderToDelete.produtoCodigo} · ${orderToDelete.lote || "—"}`,
            },
            {
              label: `${t("plate")} / ${t("destination")}`,
              value: `${orderToDelete.placa} · ${orderToDelete.destino}`,
            },
          ]}
          description={t("deleteOrderDesc")}
          confirmLabel={t("confirmDelete")}
          busy={deleteBusy}
          onCancel={() => setOrderToDelete(null)}
          onConfirm={() => void confirmDeleteOrder()}
        />
      )}{" "}
    </div>
  );
}
