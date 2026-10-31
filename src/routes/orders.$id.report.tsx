import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Printer, ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SealColorBadge } from "@/components/SealColorBadge";
import { getOrder, listEvents } from "@/services/api";
import { formatDate, formatDateTime } from "@/lib/dates";
import {
  STATUS_LABELS,
  PROFILE_LABELS,
  DEFAULT_CHECKLIST,
  LOADING_EVENT_LABELS,
  PAUSE_REASONS,
} from "@/config/status";
import type { AuditEvent, Order, PauseReason } from "@/types/domain";
export const Route = createFileRoute("/orders/$id/report")({
  head: () => ({ meta: [{ title: "Relatório de rastreabilidade — Controle de Lacres" }] }),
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
  gate: "Lacre inferior revisado na portaria",
  finalize: "Saída liberada e processo finalizado",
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
    a.etapa ? `Etapa: ${a.etapa}` : null,
    a.cor ? `Cor: ${a.cor}` : null,
    a.itemId
      ? `${DEFAULT_CHECKLIST.find((i) => i.id === a.itemId)?.label || `Item ${a.itemId}`}: ${{ sim: "Sim", nao: "Não", na: "Não se aplica" }[String(a.resposta)] || a.resposta}`
      : null,
    a.motorista ? `Motorista: ${a.motorista} · RG ${a.rg}` : null,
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
            <p className="report-overline">CONTROLE DE LACRES</p>
            <h1>Rastreabilidade da produção</h1>
            <p>Registro da ordem, conferências e movimentação do material</p>
          </div>
          <div className="report-identity">
            <strong>AkzoNobel</strong>
            <span>{order.code}</span>
            <small>{STATUS_LABELS[order.status]}</small>
          </div>
        </header>
        <div className="report-summary">
          <KV label="Carreta" value={order.placa} />
          <KV
            label="Volume programado"
            value={`${Number(order.volumeProgramado).toLocaleString("pt-BR")} L`}
          />
          <KV label="Lacres conferidos" value={`${order.verifiedSeals.length} / 6`} />
          <KV label="Revisão final" value={`${order.gateChecks.length} / 3`} />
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
          {order.blockReason && <p className="report-alert">Bloqueio: {order.blockReason}</p>}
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
                    g = order.gateChecks.find((g) => g.position === s.position);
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
                      <td>
                        {a?.stage === "superior" ? (
                          "Não se aplica"
                        ) : (
                          <Stamp name={g?.checkedBy} at={g?.checkedAt} />
                        )}
                      </td>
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
            <KV label="Nº inspeção Inmetro" value={order.checklist.inmetroInspection} />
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
            <KV label="Pausas registradas" value={String(pauseCount)} />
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
            <KV label="RG" value={order.driver?.document} />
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
            <KV label="Revisão dos inferiores" value={`${order.gateChecks.length} de 3 lacres`} />
            <KV label="Saída liberada por" value={order.finalizedBy} />
            <KV label="Data e hora da saída" value={formatDateTime(order.gateFinishedAt)} />
          </dl>
          <p className="report-note">
            {finished
              ? "Processo encerrado após a nova leitura dos três lacres inferiores na portaria."
              : "Processo ainda não encerrado. A saída depende da conclusão de todas as etapas."}
          </p>
        </Section>
        <Section number="07" title="Linha do tempo completa do material">
          <p className="report-caption">
            {events.length} eventos · horários de Brasília (America/Sao_Paulo) · ordem cronológica
          </p>
          <ol className="report-timeline">
            {events.map((e, i) => (
              <li key={e.id}>
                <time>
                  <span className="report-event-number">{String(i + 1).padStart(2, "0")}</span>
                  {formatDateTime(e.at)}
                </time>
                <div>
                  <strong>{ACTIONS[e.action] || e.action}</strong>
                  <p className="report-actor">
                    {e.user} · {PROFILE_LABELS[e.profile] || e.profile}
                  </p>
                  {eventDetails(e) && <p>{eventDetails(e)}</p>}
                  {e.justification && (
                    <p className="report-justification">Justificativa: {e.justification}</p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </Section>
        <footer className="report-footer">
          <span>{order.code} · Controle de Lacres</span>
          <span>Documento {finished ? "final" : "parcial"} · AkzoNobel</span>
        </footer>
      </article>
    </AppShell>
  );
}
