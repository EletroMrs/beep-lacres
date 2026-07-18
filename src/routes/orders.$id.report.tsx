import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { getOrder, listEvents } from "@/services/api";
import type { AuditEvent, Order } from "@/types/domain";
import { ALL_POSITIONS, POSITION_LABELS } from "@/types/domain";
import { Printer } from "lucide-react";

export const Route = createFileRoute("/orders/$id/report")({
  head: () => ({ meta: [{ title: "Relatório Final" }] }),
  component: ReportPage,
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-4 rounded-lg border border-panel-border bg-panel p-4">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

function KV({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{k}</div>
      <div className="text-sm font-medium">{v ?? "—"}</div>
    </div>
  );
}

function ReportPage() {
  const { id } = Route.useParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [events, setEvents] = useState<AuditEvent[]>([]);

  useEffect(() => {
    getOrder(id).then((o) => o && setOrder(o));
    listEvents(id).then(setEvents);
  }, [id]);

  if (!order) return <AppShell><div>Carregando...</div></AppShell>;

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-panel-border pb-4">
        <div>
          <div className="font-mono text-sm text-brand">{order.code}</div>
          <h1 className="text-2xl font-bold tracking-tight">Relatório final</h1>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <StatusBadge status={order.status} />
          <button onClick={() => window.print()} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-2.5 text-sm font-semibold text-brand-foreground hover:bg-brand/90 transition active:scale-95">
            <Printer size={16} /> <span className="hidden sm:inline">Imprimir / PDF</span><span className="sm:hidden">PDF</span>
          </button>
        </div>
      </div>

      <Section title="Dados da carreta e produto">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <KV k="Placa" v={order.placa} />
          <KV k="Destino" v={order.destino} />
          <KV k="Transportadora" v={order.transportadora} />
          <KV k="Tanque" v={order.tanque} />
          <KV k="Código" v={order.produtoCodigo} />
          <KV k="Descrição" v={order.produtoDescricao} />
          <KV k="Lote" v={order.lote} />
          <KV k="Volume programado" v={`${order.volumeProgramado.toLocaleString("pt-BR")} L`} />
        </div>
      </Section>

      <Section title="Lacres">
        <div className="overflow-x-auto -mx-4 px-4">
          <table className="w-full min-w-[500px] text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr><th className="text-left py-1">Posição</th><th className="text-left">Cadastrado</th><th className="text-left">Conferido</th><th className="text-left">Aplicado</th></tr>
            </thead>
            <tbody>
              {ALL_POSITIONS.map((p) => {
                const exp = order.expectedSeals.find((s) => s.position === p);
                const ver = exp && order.verifiedSeals.find((v) => v.code === exp.code);
                const app = order.appliedSeals.find((a) => a.position === p);
                return (
                  <tr key={p} className="border-t border-panel-border">
                    <td className="py-2">{POSITION_LABELS[p]}</td>
                    <td className="font-mono py-2">{exp?.code ?? "—"}</td>
                    <td className="font-mono py-2">{ver ? "✓ " + exp?.code : "—"}</td>
                    <td className="font-mono py-2">{app?.code ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Checklist">
        {order.checklist.responses.length === 0 ? <div className="text-sm text-muted-foreground">Sem respostas.</div> : (
          <ul className="space-y-1 text-sm">
            {order.checklist.responses.map((r) => (
              <li key={r.itemId}>
                <span className="text-muted-foreground">Item {r.itemId}:</span>{" "}
                <span className={r.answer === "sim" ? "text-success" : r.answer === "nao" ? "text-danger" : "text-warn"}>{r.answer.toUpperCase()}</span>
                {r.observation && <span className="text-muted-foreground"> — {r.observation}</span>}
                {r.exceptionApprovedBy && <span className="text-warn"> (exceção por {r.exceptionApprovedBy})</span>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Liderança e LOTO">
        {order.release ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <KV k="Liderança" v={order.release.leaderName} />
            <KV k="RE" v={order.release.leaderRE} />
            <KV k="Liberado em" v={new Date(order.release.releasedAt).toLocaleString("pt-BR")} />
            <KV k="LOTO removido" v={order.release.lotoRemovido ? "Sim" : "Não"} />
            {order.release.observation && <div className="md:col-span-4"><KV k="Observação" v={order.release.observation} /></div>}
          </div>
        ) : <div className="text-sm text-muted-foreground">Ainda não liberado.</div>}
      </Section>

      <Section title="Carregamento">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <KV k="Início" v={order.loading.startedAt ? new Date(order.loading.startedAt).toLocaleString("pt-BR") : "—"} />
          <KV k="Término" v={order.loading.finishedAt ? new Date(order.loading.finishedAt).toLocaleString("pt-BR") : "—"} />
          <KV k="Volume carregado" v={order.loading.volumeLoaded ? `${order.loading.volumeLoaded.toLocaleString("pt-BR")} L` : "—"} />
          <KV k="Ocorrências" v={order.loading.occurrences} />
        </div>
      </Section>

      {order.driver && (
        <Section title="Motorista e saída">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <KV k="Nome" v={order.driver.name} />
            <KV k="CPF/RG" v={order.driver.document} />
            <KV k="Data" v={order.driver.exitDate} />
            <KV k="Horário" v={order.driver.exitTime} />
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {order.driver.driverSignature && (
              <div><div className="text-xs text-muted-foreground">Assinatura motorista</div><img src={order.driver.driverSignature} alt="motorista" className="mt-1 rounded border border-panel-border" /></div>
            )}
            {order.driver.operatorSignature && (
              <div><div className="text-xs text-muted-foreground">Assinatura operador</div><img src={order.driver.operatorSignature} alt="operador" className="mt-1 rounded border border-panel-border" /></div>
            )}
          </div>
        </Section>
      )}

      <Section title="Linha do tempo (auditoria)">
        <ul className="space-y-1 text-xs">
          {events.map((e) => (
            <li key={e.id} className="flex gap-2">
              <span className="text-muted-foreground">{new Date(e.at).toLocaleString("pt-BR")}</span>
              <span className="font-mono text-brand">{e.action}</span>
              <span className="text-muted-foreground">— {e.user} ({e.profile})</span>
              {e.justification && <span className="text-warn">justificativa: {e.justification}</span>}
            </li>
          ))}
        </ul>
      </Section>
    </AppShell>
  );
}
