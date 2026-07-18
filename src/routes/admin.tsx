import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { listEvents } from "@/services/api";
import type { AuditEvent } from "@/types/domain";
import { DEFAULT_CHECKLIST, PROFILE_LABELS } from "@/config/status";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Administração" }] }),
  component: AdminPage,
});

function AdminPage() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  useEffect(() => { listEvents().then(setEvents); }, []);
  return (
    <AppShell>
      <h1 className="mb-4 text-2xl font-semibold">Administração</h1>

      <section className="mb-6 rounded-lg border border-panel-border bg-panel p-4">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Perfis disponíveis (demo)</h2>
        <ul className="space-y-1 text-sm">
          {Object.entries(PROFILE_LABELS).map(([k, v]) => (
            <li key={k}><span className="font-mono text-brand">{k}</span> — {v}</li>
          ))}
        </ul>
      </section>

      <section className="mb-6 rounded-lg border border-panel-border bg-panel p-4">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Itens do checklist</h2>
        <ol className="space-y-1 text-sm">
          {DEFAULT_CHECKLIST.map((i) => (
            <li key={i.id}><span className="text-muted-foreground">{i.id}.</span> {i.label} {i.allowNA && <span className="text-warn text-xs">(N/A permitido)</span>}</li>
          ))}
        </ol>
      </section>

      <section className="rounded-lg border border-panel-border bg-panel p-4">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Auditoria — últimos {events.length} eventos</h2>
        <div className="max-h-[500px] overflow-y-auto overflow-x-auto -mx-4 px-4">
          <table className="w-full text-xs min-w-[750px]">
            <thead className="sticky top-0 bg-panel text-muted-foreground">
              <tr>
                <th className="p-2 text-left">Quando</th>
                <th className="p-2 text-left">Usuário</th>
                <th className="p-2 text-left">Perfil</th>
                <th className="p-2 text-left">Ação</th>
                <th className="p-2 text-left">Ordem</th>
                <th className="p-2 text-left">Justificativa</th>
                <th className="p-2 text-left">Modo</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id} className="border-t border-panel-border">
                  <td className="p-2">{new Date(e.at).toLocaleString("pt-BR")}</td>
                  <td className="p-2">{e.user}</td>
                  <td className="p-2">{e.profile}</td>
                  <td className="p-2 font-mono text-brand">{e.action}</td>
                  <td className="p-2">{e.orderId?.slice(0, 8)}</td>
                  <td className="p-2">{e.justification}</td>
                  <td className="p-2">{e.online ? "online" : "offline"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
