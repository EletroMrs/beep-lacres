import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { createOrder } from "@/services/api";
import { useActor } from "@/context/ProfileContext";

export const Route = createFileRoute("/orders/new")({
  head: () => ({ meta: [{ title: "Nova Ordem — Controle de Lacres" }] }),
  component: NewOrder,
});

const schema = z.object({
  data: z.string().min(1, "Informe a data"),
  placa: z.string().trim().min(6, "Placa inválida").max(10),
  destino: z.string().trim().min(2),
  transportadora: z.string().trim().min(2),
  tanque: z.string().trim().min(1),
  produtoCodigo: z.string().trim().min(1),
  produtoDescricao: z.string().trim().min(1),
  lote: z.string().trim().min(1),
  volumeProgramado: z.coerce.number().positive("Volume deve ser > 0"),
  observacoes: z.string().optional(),
});

type Form = z.infer<typeof schema>;

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      {children}
      {error && <div className="mt-1 text-xs text-danger">{error}</div>}
    </label>
  );
}

function NewOrder() {
  const nav = useNavigate();
  const actor = useActor();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { data: new Date().toISOString().slice(0, 10) },
  });

  async function onSubmit(v: Form) {
    if (actor.profile !== "cadastro" && actor.profile !== "admin") {
      toast.error("Apenas Cadastro/Expedição ou Admin podem criar ordens.");
      return;
    }
    try {
      const order = await createOrder({ ...v, placa: v.placa.toUpperCase() }, actor);
      toast.success(`Ordem ${order.code} criada`);
      nav({ to: "/orders/$id/seals", params: { id: order.id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    }
  }

  const inputCls = "w-full rounded-md border border-panel-border bg-background px-3 py-2 text-sm text-foreground focus:border-brand focus:outline-none";

  return (
    <AppShell>
      <h1 className="mb-4 text-2xl font-semibold">Nova Ordem de Lacração</h1>
      <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 rounded-lg border border-panel-border bg-panel p-6 md:grid-cols-2">
        <Field label="Data" error={errors.data?.message}><input type="date" {...register("data")} className={inputCls} /></Field>
        <Field label="Placa da carreta" error={errors.placa?.message}><input {...register("placa")} className={inputCls} placeholder="ABC1D23" /></Field>
        <Field label="Destino" error={errors.destino?.message}><input {...register("destino")} className={inputCls} placeholder="Curitiba/PR" /></Field>
        <Field label="Transportadora" error={errors.transportadora?.message}><input {...register("transportadora")} className={inputCls} /></Field>
        <Field label="Tanque de origem" error={errors.tanque?.message}><input {...register("tanque")} className={inputCls} /></Field>
        <Field label="Código do produto" error={errors.produtoCodigo?.message}><input {...register("produtoCodigo")} className={inputCls} /></Field>
        <Field label="Descrição do produto" error={errors.produtoDescricao?.message}><input {...register("produtoDescricao")} className={inputCls} /></Field>
        <Field label="Lote" error={errors.lote?.message}><input {...register("lote")} className={inputCls} /></Field>
        <Field label="Volume programado (L)" error={errors.volumeProgramado?.message}><input type="number" step="0.01" {...register("volumeProgramado")} className={inputCls} /></Field>
        <Field label="Observações"><textarea rows={2} {...register("observacoes")} className={inputCls} /></Field>

        <div className="md:col-span-2 flex justify-end gap-2">
          <button type="submit" disabled={isSubmitting} className="rounded-md bg-brand px-6 py-2 text-sm font-medium text-brand-foreground hover:bg-brand/90 disabled:opacity-50">
            Criar ordem
          </button>
        </div>
      </form>
    </AppShell>
  );
}
