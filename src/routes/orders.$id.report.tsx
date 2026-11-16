import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Printer, ArrowLeft, Clock } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SealColorBadge } from "@/components/SealColorBadge";
import { getOrder, listEvents } from "@/services/api";
import {
  computeOrderTiming,
  formatDate,
  formatDateTime,
  formatDetailedDuration,
  formatRG,
  timestampDate,
} from "@/lib/dates";
import {
  STATUS_LABELS,
  PROFILE_LABELS,
  DEFAULT_CHECKLIST,
  LOADING_EVENT_LABELS,
  PAUSE_REASONS,
  formatBlockReason,
  formatStageName,
} from "@/config/status";
import type { AuditEvent, Order, PauseReason } from "@/types/domain";
export const Route = createFileRoute("/orders/$id/report")({
  head: () => ({ meta: [{ title: "Relatório de rastreabilidade — Seal Control" }] }),
  component: ReportPage,
});
const ACTIONS: Record<string, string> = {
  create: "Ordem de produção cadastrada",
  seal_color: "Cor dos lacres definida",
  register: "Lacre cadastrado",
  remove: "Lacre removido do cadastro",
  release: "Ordem liberada para conferência",
  verify: "Conferência inicial do lacre",
  answer: "Inspeção do checklist",
  checklist: "Checklist concluído",
  hygiene: "Certificado de higienização registrado",
  hygiene_expired: "Bloqueio: higienização vencida",
  apply: "Lacre aplicado",
  leadership: "Liberação da liderança e LOTO",
  start: "Carregamento iniciado",
  pause: "Carregamento pausado",
  resume: "Carregamento retomado",
  finish: "Carregamento concluído",
  driver: "Dados do motorista registrados",
  gate: "Lacre revisado na portaria",
  finalize: "Saída liberada e processo finalizado",
  checklist_bloqueado: "Checklist bloqueado para análise da supervisão",
  divergencia: "Bloqueio por divergência",
  unblock: "Ordem desbloqueada pelo administrador",
  cancel: "Ordem cancelada",
};
function parse(value: unknown): Record<string, string | undefined> {
  try {
    const decoded: unknown = typeof value === "string" ? JSON.parse(value || "{}") : value;
    if (!decoded || typeof decoded !== "object" || Array.isArray(decoded)) return {};
    return Object.fromEntries(Object.entries(decoded).filter(([, v]) => typeof v === "string"));
  } catch {
    return {};
  }
}
function eventDetails(e: AuditEvent) {
  const a = parse(e.after),
    b = parse(e.before);
  return [
    a.lacre ? `Lacre: ${a.lacre}` : b.lacre ? `Lacre removido: ${b.lacre}` : null,
    a.codigo_lido ? `Código lido: ${a.codigo_lido}` : null,
    a.etapa ? `Etapa: ${formatStageName(a.etapa)}` : null,
    a.cor ? `Cor: ${a.cor}` : null,
    a.itemId
      ? `${DEFAULT_CHECKLIST.find((i) => i.id === a.itemId)?.label || `Item ${a.itemId}`}: ${{ sim: "Sim", nao: "Não", na: "Não se aplica" }[String(a.resposta)] || a.resposta}`
      : null,
    a.motorista ? `Motorista: ${a.motorista} · RG ${formatRG(a.rg)}` : null,
    a.hygieneCertDate ? `Higienização: ${formatDate(a.hygieneCertDate)}` : null,
    a.motivo ? `Motivo: ${PAUSE_REASONS[a.motivo as PauseReason] || a.motivo}` : null,
    a.observacao,
    a.status && a.status !== b.status
      ? `Situação: ${STATUS_LABELS[a.status as keyof typeof STATUS_LABELS] || a.status}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
function Section({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="report-section">
      <h2>
        <span>{number}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}
function KV({ label, value }: { label: string; value?: ReactNode }) {
  return (
    <div className="report-kv">
      <dt>{label}</dt>
      <dd>{value || "—"}</dd>
    </div>
  );
}
function Stamp({ name, at }: { name?: string; at?: string }) {
  return at ? (
    <>
      <strong>{name || "Registro anterior"}</strong>
      <small>{formatDateTime(at)}</small>
    </>
  ) : (
    <>Pendente</>
  );
}

interface PhaseDefinition {
  id: string;
  step: string;
  title: string;
}

const REPORT_PHASES: PhaseDefinition[] = [
  { id: "cadastro", step: "Etapa 01", title: "Abertura da Ordem e Cadastro de Lacres" },
  { id: "conferencia", step: "Etapa 02", title: "Conferência Inicial dos Lacres" },
  { id: "checklist", step: "Etapa 03", title: "Inspeção, Higienização e Checklist" },
  { id: "inferiores", step: "Etapa 04", title: "Aplicação dos Lacres Inferiores (Saídas)" },
  { id: "lideranca", step: "Etapa 05", title: "Liberação da Liderança e LOTO" },
  { id: "carregamento", step: "Etapa 06", title: "Carregamento e Controle de Pausas" },
  { id: "superiores", step: "Etapa 07", title: "Aplicação dos Lacres Superiores (Bocas)" },
  { id: "portaria", step: "Etapa 08", title: "Motorista, Portaria e Liberação Final" },
];

function resolveEventPhaseId(e: AuditEvent, currentPhaseId: string): string {
  const a = parse(e.after);
  const b = parse(e.before);
  switch (e.action) {
    case "create":
    case "seal_color":
    case "register":
    case "remove":
    case "release":
      return "cadastro";
    case "verify":
      return "conferencia";
    case "hygiene":
    case "hygiene_expired":
    case "answer":
    case "checklist":
      return "checklist";
    case "apply":
      return a.etapa === "superior" ? "superiores" : "inferiores";
    case "leadership":
      return "lideranca";
    case "start":
    case "pause":
    case "resume":
    case "finish":
      return "carregamento";
    case "driver":
    case "gate":
    case "finalize":
      return "portaria";
    default: {
      const refStatus = b.status || a.status;
      if (refStatus === "aguardando_conferencia") return "cadastro";
      if (refStatus === "conferencia_inicial") return "conferencia";
      if (refStatus === "checklist_carreta") return "checklist";
      if (refStatus === "aplicacao_lacres_inferiores") return "inferiores";
      if (refStatus === "aguardando_liberacao_lideranca") return "lideranca";
      if (refStatus === "em_carregamento" || refStatus === "carregamento_pausado")
        return "carregamento";
      if (refStatus === "aplicacao_lacres_superiores") return "superiores";
      if (refStatus === "conferencia_portaria" || refStatus === "finalizado") return "portaria";
      return currentPhaseId;
    }
  }
}

function formatShortTime(value?: string | null): string {
  if (!value) return "—";
  const date = timestampDate(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).format(date);
}

interface GroupedPhase {
  id: string;
  step: string;
  title: string;
  startedAt: string;
  finishedAt: string;
  durationLabel: string;
  actors: string[];
  hasAlert: boolean;
  items: Array<{ event: AuditEvent; seq: number }>;
}

function groupEventsByPhase(events: AuditEvent[]): GroupedPhase[] {
  const buckets = new Map<string, Array<{ event: AuditEvent; seq: number }>>();
  for (const p of REPORT_PHASES) {
    buckets.set(p.id, []);
  }

  let activePhaseId = "cadastro";
  events.forEach((event, idx) => {
    const phaseId = resolveEventPhaseId(event, activePhaseId);
    activePhaseId = phaseId;
    const list = buckets.get(phaseId) || [];
    list.push({ event, seq: idx + 1 });
    buckets.set(phaseId, list);
  });

  const result: GroupedPhase[] = [];
  let prevLastMs: number | null = null;

  for (const phase of REPORT_PHASES) {
    const items = buckets.get(phase.id) || [];
    if (items.length === 0) continue;

    const startedAt = items[0].event.at;
    const finishedAt = items[items.length - 1].event.at;
    const firstMs = timestampDate(startedAt).getTime();
    const lastMs = timestampDate(finishedAt).getTime();
    const internalSpanMs =
      !Number.isNaN(firstMs) && !Number.isNaN(lastMs) ? Math.max(0, lastMs - firstMs) : 0;
    const stageCycleMs =
      prevLastMs !== null && !Number.isNaN(lastMs)
        ? Math.max(internalSpanMs, lastMs - prevLastMs)
        : internalSpanMs;

    if (!Number.isNaN(lastMs)) {
      prevLastMs = lastMs;
    }

    const actors = Array.from(
      new Set(
        items.map(
          ({ event }) => `${event.user} (${PROFILE_LABELS[event.profile] || event.profile})`,
        ),
      ),
    );

    const hasAlert = items.some(({ event }) =>
      ["divergencia", "hygiene_expired", "unblock", "cancel"].includes(event.action),
    );

    result.push({
      id: phase.id,
      step: phase.step,
      title: phase.title,
      startedAt,
      finishedAt,
      durationLabel: formatDetailedDuration(stageCycleMs),
      actors,
      hasAlert,
      items,
    });
  }

  return result;
}
function ReportPage() {
  const { id } = Route.useParams();
  const [order, setOrder] = useState<Order | null>(null),
    [events, setEvents] = useState<AuditEvent[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([getOrder(id), listEvents(id)])
      .then(([o, e]) => {
        if (active) {
          setOrder(o);
          setEvents(e);
          document.title = `${o.code} - Relatório de rastreabilidade`;
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (!order)
    return (
      <AppShell>
        <div className={`notice ${error ? "text-danger" : ""}`} role={error ? "alert" : undefined}>
          {error || "Preparando relatório e histórico completo…"}
        </div>
      </AppShell>
    );
  const finished = order.status === "finalizado";
  const pauseCount = order.loading.events.filter((e) => e.type === "pausa").length;
  const timing = computeOrderTiming(order);
  const groupedPhases = groupEventsByPhase(events);
  return (
    <AppShell>
      <div className="report-toolbar print:hidden">
        <Link to="/history" className="secondary-button">
          <ArrowLeft size={15} />
          Histórico
        </Link>
        <p>
          Relatório {finished ? "concluído" : "parcial"} · {events.length} registros
        </p>
        <button className="primary-button" onClick={() => window.print()}>
          <Printer size={16} />
          Imprimir / salvar PDF
        </button>
      </div>
      <article className="trace-report">
        <header className="report-header">
          <div>
            <p className="report-overline">SEAL CONTROL</p>
            <h1>Rastreabilidade da produção</h1>
            <p>Registro da ordem, conferências e movimentação do material</p>
          </div>
          <div className="report-identity">
            <strong>AkzoNobel</strong>
            <span>{order.code}</span>
            <small>{STATUS_LABELS[order.status]}</small>
          </div>
        </header>

        {/* Destaque do Tempo Total da Operação no Topo */}
        <div className="mx-6 mt-5 rounded-xl border border-brand/25 bg-brand/5 px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="section-icon !w-10 !h-10 !rounded-xl">
              <Clock size={20} />
            </span>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand block">
                Tempo da operação (do início ao fim)
              </span>
              <strong className="text-lg font-mono font-bold text-foreground">
                {timing.effectiveFormatted}
              </strong>
              {timing.pausedMs > 0 ? (
                <span className="ml-2 text-xs text-muted-foreground">
                  (Tempo bruto: {timing.totalFormatted} · Pausas descontadas:{" "}
                  {timing.pausedFormatted} em {pauseCount} pausa{pauseCount === 1 ? "" : "s"})
                </span>
              ) : (
                <span className="ml-2 text-xs text-muted-foreground">
                  (Sem pausas registradas no processo)
                </span>
              )}
            </div>
          </div>
          <div className="text-xs text-muted-foreground font-mono">
            <span>Início: {formatDateTime(order.createdAt)}</span>
            {(order.finalizedAt || order.gateFinishedAt) && (
              <span className="ml-3">
                · Conclusão: {formatDateTime(order.finalizedAt || order.gateFinishedAt)}
              </span>
            )}
          </div>
        </div>

        <div className="report-summary">
          <KV label="Carreta" value={order.placa} />
          <KV
            label="Volume programado"
            value={`${Number(order.volumeProgramado).toLocaleString("pt-BR")} L`}
          />
          <KV label="Tempo da operação" value={timing.effectiveFormatted} />
          <KV label="Revisão final (Portaria)" value={`${order.gateChecks.length} / 3`} />
        </div>
        <Section number="01" title="Ordem de produção e material">
          <dl className="report-grid">
            <KV label="Data da ordem" value={formatDate(order.data)} />
            <KV label="Destino" value={order.destino} />
            <KV label="Transportadora" value={order.transportadora} />
            <KV label="Tanque de origem" value={order.tanque} />
            <KV label="Código do produto" value={order.produtoCodigo} />
            <KV label="Descrição do produto" value={order.produtoDescricao} />
            <KV label="Lote" value={order.lote} />
            <KV
              label="Cor dos lacres"
              value={order.sealColor ? <SealColorBadge color={order.sealColor} /> : "Não informada"}
            />
            <KV label="Cadastrado por" value={order.createdBy} />
            <KV label="Data e hora do cadastro" value={formatDateTime(order.createdAt)} />
          </dl>
          {order.observacoes && <p className="report-note">Observações: {order.observacoes}</p>}
          {order.blockReason && (
            <p className="report-alert">Bloqueio: {formatBlockReason(order.blockReason)}</p>
          )}
        </Section>
        <Section number="02" title="Rastreabilidade dos seis lacres">
          <div className="report-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Número / etapa</th>
                  <th>Cadastro</th>
                  <th>Conferência inicial</th>
                  <th>Aplicação</th>
                  <th>Portaria</th>
                </tr>
              </thead>
              <tbody>
                {order.expectedSeals.map((s) => {
                  const v = order.verifiedSeals.find((v) => v.position === s.position),
                    a = order.appliedSeals.find((a) => a.position === s.position),
                    g = order.gateChecks.find(
                      (g) => (s.code && g.code === s.code) || g.position === s.position,
                    );
                  return (
                    <tr key={s.position}>
                      <td>
                        <strong className="report-seal">
                          {s.code || "Não exibido para este perfil"}
                        </strong>
                        <small>
                          {a
                            ? a.stage === "inferior"
                              ? "Inferior / saída"
                              : "Superior / boca"
                            : "Ainda não aplicado"}
                        </small>
                      </td>
                      <td>
                        <Stamp name={s.createdBy} at={s.createdAt} />
                      </td>
                      <td>
                        <Stamp name={v?.verifiedBy} at={v?.verifiedAt} />
                      </td>
                      <td>
                        <Stamp name={a?.appliedBy} at={a?.appliedAt} />
                      </td>
                      <td>{g ? <Stamp name={g.checkedBy} at={g.checkedAt} /> : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!order.expectedSeals.length && <p>Sem lacres cadastrados.</p>}
        </Section>
        <Section number="03" title="Inspeção, higienização e checklist">
          <dl className="report-grid">
            <KV
              label="Nº do certificado de higienização"
              value={order.checklist.hygieneCertNumber || order.checklist.inmetroInspection}
            />
            <KV label="Data da inspeção" value={formatDate(order.checklist.inmetroDate)} />
            <KV label="Próxima inspeção" value={formatDate(order.checklist.inmetroNext)} />
            <KV label="Última higienização" value={formatDate(order.checklist.hygieneCertDate)} />
            <KV
              label="Próxima higienização (+3 meses)"
              value={formatDate(order.checklist.hygieneCertValidity)}
            />
            <KV
              label="Checklist aprovado"
              value={
                order.checklist.approvedAt ? (
                  <Stamp name={order.checklist.approvedBy} at={order.checklist.approvedAt} />
                ) : (
                  "Pendente"
                )
              }
            />
          </dl>
          <div className="report-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Verificação</th>
                  <th>Resposta / observação</th>
                  <th>Responsável / data e hora</th>
                </tr>
              </thead>
              <tbody>
                {DEFAULT_CHECKLIST.map((item) => {
                  const r = order.checklist.responses.find((r) => r.itemId === item.id);
                  return (
                    <tr key={item.id}>
                      <td>{item.label}</td>
                      <td>
                        {r ? { sim: "Sim", nao: "Não", na: "Não se aplica" }[r.answer] : "Pendente"}
                        {r?.observation && <small>{r.observation}</small>}
                        {r?.exceptionApprovedBy && (
                          <small>Exceção aprovada por {r.exceptionApprovedBy}</small>
                        )}
                      </td>
                      <td>
                        <Stamp name={r?.answeredBy} at={r?.answeredAt} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
        <Section number="04" title="Liberação da liderança">
          <dl className="report-grid">
            <KV label="Responsável" value={order.release?.leaderName} />
            <KV
              label="Data e hora da liberação"
              value={formatDateTime(order.release?.releasedAt)}
            />
            <KV
              label="LOTO removido"
              value={order.release ? (order.release.lotoRemovido ? "Sim" : "Não") : "Pendente"}
            />
          </dl>
          {order.release && (
            <p className="report-note">
              Carreta, tanque, produto, lote, linha, manobras, válvulas e condição segura
              confirmados pela liderança.
            </p>
          )}
          {order.release?.observation && (
            <p className="report-note">Observação: {order.release.observation}</p>
          )}
        </Section>
        <Section number="05" title="Carregamento e trocas de operador">
          <dl className="report-grid">
            <KV
              label="Início"
              value={<Stamp name={order.loading.startedBy} at={order.loading.startedAt} />}
            />
            <KV
              label="Conclusão"
              value={<Stamp name={order.loading.finishedBy} at={order.loading.finishedAt} />}
            />
            <KV
              label="Volume carregado"
              value={
                order.loading.volumeLoaded
                  ? `${order.loading.volumeLoaded.toLocaleString("pt-BR")} L`
                  : "Pendente"
              }
            />
            <KV
              label="Pausas registradas"
              value={`${pauseCount} (${timing.pausedFormatted})`}
            />
          </dl>
          <ol className="report-timeline">
            {order.loading.events.map((e) => (
              <li key={e.id}>
                <time>{formatDateTime(e.at)}</time>
                <div>
                  <strong>{LOADING_EVENT_LABELS[e.type]}</strong>
                  <p>
                    {e.user} ·{" "}
                    {PROFILE_LABELS[e.profile as keyof typeof PROFILE_LABELS] || e.profile}
                  </p>
                  {e.reason && <p>Motivo: {PAUSE_REASONS[e.reason]}</p>}
                  {e.observation && <p>{e.observation}</p>}
                  {e.occurrences && <p>Ocorrências: {e.occurrences}</p>}
                </div>
              </li>
            ))}
          </ol>
          {order.loading.occurrences && (
            <p className="report-note">Ocorrências: {order.loading.occurrences}</p>
          )}
          {order.loading.observation && (
            <p className="report-note">Observação final: {order.loading.observation}</p>
          )}
        </Section>
        <Section number="06" title="Motorista e conferência final da portaria">
          <dl className="report-grid">
            <KV label="Nome do motorista" value={order.driver?.name} />
            <KV label="RG" value={formatRG(order.driver?.document)} />
            <KV
              label="Dados registrados por"
              value={
                order.driver ? (
                  <Stamp name={order.driver.recordedBy} at={order.driver.recordedAt} />
                ) : (
                  "Pendente"
                )
              }
            />
            <KV
              label="Lacres conferidos na portaria"
              value={`${order.gateChecks.length} de 3 lacres`}
            />
            <KV label="Saída liberada por" value={order.finalizedBy} />
            <KV label="Data e hora da saída" value={formatDateTime(order.gateFinishedAt)} />
          </dl>
          <p className="report-note">
            {finished
              ? "Processo encerrado após a conferência de três lacres na portaria."
              : "Processo ainda não encerrado. A saída depende da conclusão de todas as etapas."}
          </p>
        </Section>
        <Section number="07" title="Linha do tempo completa do material (por etapa)">
          <p className="report-caption">
            {events.length} eventos agrupados em {groupedPhases.length} etapas · horários de
            Brasília (America/Sao_Paulo) · tempos calculados por fase
          </p>
          <div className="report-phase-list">
            {groupedPhases.map((phase) => {
              const singleActor = phase.actors.length === 1;
              return (
                <div
                  key={phase.id}
                  className={`report-phase-card ${phase.hasAlert ? "has-alert" : ""}`}
                >
                  <div className="report-phase-header">
                    <div className="report-phase-title-group">
                      <span className="report-phase-step">{phase.step}</span>
                      <div>
                        <h3>{phase.title}</h3>
                        <p className="report-phase-actors">
                          Responsável: <strong>{phase.actors.join(" · ")}</strong> ·{" "}
                          {phase.items.length}{" "}
                          {phase.items.length === 1 ? "registro" : "registros"}
                        </p>
                      </div>
                    </div>
                    <div className="report-phase-timing">
                      <span className="report-phase-window">
                        Início: <b>{formatDateTime(phase.startedAt)}</b>
                        {phase.finishedAt !== phase.startedAt && (
                          <>
                            {" "}
                            · Fim: <b>{formatDateTime(phase.finishedAt)}</b>
                          </>
                        )}
                      </span>
                      <span className="report-phase-duration">
                        <Clock size={12} />
                        Tempo da fase: <strong>{phase.durationLabel}</strong>
                      </span>
                    </div>
                  </div>

                  <ol className="report-phase-events-grid">
                    {phase.items.map(({ event: e, seq }) => {
                      const detail = eventDetails(e);
                      const isAlertEvent = [
                        "divergencia",
                        "hygiene_expired",
                        "unblock",
                        "cancel",
                      ].includes(e.action);
                      return (
                        <li
                          key={e.id}
                          className={`report-phase-event-chip ${isAlertEvent ? "is-alert" : ""}`}
                        >
                          <div className="report-chip-top">
                            <span className="report-event-number">
                              #{String(seq).padStart(2, "0")}
                            </span>
                            <strong>{ACTIONS[e.action] || e.action}</strong>
                            <time>{formatShortTime(e.at)}</time>
                          </div>
                          {detail && <p className="report-chip-detail">{detail}</p>}
                          {!singleActor && (
                            <p className="report-chip-actor">
                              {e.user} · {PROFILE_LABELS[e.profile] || e.profile}
                            </p>
                          )}
                          {e.justification && (
                            <p className="report-justification">
                              Justificativa: {e.justification}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              );
            })}
          </div>
        </Section>
        <footer className="report-footer">
          <span>{order.code} · Seal Control</span>
          <span>Documento {finished ? "final" : "parcial"} · AkzoNobel</span>
        </footer>
      </article>
    </AppShell>
  );
}
