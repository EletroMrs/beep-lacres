import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { OperationsDashboard } from "@/components/OperationsDashboard";
export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Visão geral — Controle de Lacres" }] }),
  component: Dashboard,
});
function Dashboard() {
  return (
    <AppShell>
      <OperationsDashboard />
    </AppShell>
  );
}
