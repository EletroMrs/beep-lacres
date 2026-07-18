import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { SignaturePad } from "@/components/SignaturePad";
import { getOrder, saveDriver } from "@/services/api";
import type { Order } from "@/types/domain";
import { useActor } from "@/context/ProfileContext";

export const Route = createFileRoute("/orders/$id/driver")({
  head: () => ({ meta: [{ title: "Motorista e Saída" }] }),
  component: DriverPage,
});

function DriverPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const actor = useActor();
  const [order, setOrder] = useState<Order | null>(null);
  const [name, setName] = useState("");
  const [document, setDocument] = useState("");
  const [exitDate, setExitDate] = useState(new Date().toISOString().slice(0, 10));
  const [exitTime, setExitTime] = useState(new Date().toTimeString().slice(0, 5));
  const [docsReceived, setDocsReceived] = useState(true);
  const [driverSig, setDriverSig] = useState<string | undefined>();
  const [operatorSig, setOperatorSig] = useState<string | undefined>();

  useEffect(() => { getOrder(id).then((o) => o && setOrder(o)); }, [id]);
  if (!order) return <AppShell><div>Carregando...</div></AppShell>;

  async function submit() {
    try {
      await saveDriver(id, {
        name, document, exitDate, exitTime, docsReceived,
        driverSignature: driverSig, operatorSignature: operatorSig,
      }, actor);
      toast.success("Ordem finalizada");
      nav({ to: "/orders/$id/report", params: { id } });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }

  const inputCls = "w-full rounded-md border border-panel-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-brand focus:outline-none";

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-panel-border pb-4">
        <div>
          <div className="font-mono text-sm text-brand">{order.code}</div>
          <h1 className="text-2xl font-bold tracking-tight">Motorista e saída</h1>
        </div>
        <div className="self-start sm:self-auto">
          <StatusBadge status={order.status} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 rounded-lg border border-panel-border bg-panel p-6 lg:grid-cols-2">
        <label className="text-xs">Nome do motorista
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls + " mt-1"} />
        </label>
        <label className="text-xs">CPF ou RG
          <input value={document} onChange={(e) => setDocument(e.target.value)} className={inputCls + " mt-1"} />
        </label>
        <label className="text-xs">Data da saída
          <input type="date" value={exitDate} onChange={(e) => setExitDate(e.target.value)} className={inputCls + " mt-1"} />
        </label>
        <label className="text-xs">Horário da saída
          <input type="time" value={exitTime} onChange={(e) => setExitTime(e.target.value)} className={inputCls + " mt-1"} />
        </label>
        <label className="flex items-center gap-3 rounded border border-panel-border bg-panel-elev px-3 py-3 lg:col-span-2 transition active:scale-[0.99] active:bg-panel-elev/80 cursor-pointer">
          <input 
            type="checkbox" 
            checked={docsReceived} 
            onChange={(e) => setDocsReceived(e.target.checked)} 
            className="h-5 w-5 rounded border-panel-border text-brand focus:ring-brand focus:ring-offset-0 bg-background"
          />
          <span className="text-sm font-semibold">Motorista recebeu os documentos</span>
        </label>

        <SignaturePad label="Assinatura do motorista" value={driverSig} onChange={setDriverSig} />
        <SignaturePad label="Assinatura do operador" value={operatorSig} onChange={setOperatorSig} />

        <button
          onClick={submit}
          disabled={!name || !document || !driverSig || !operatorSig}
          className="lg:col-span-2 rounded-md bg-success px-4 py-3 font-medium text-background hover:bg-success/90 disabled:opacity-40"
        >
          Finalizar ordem
        </button>
      </div>
    </AppShell>
  );
}
