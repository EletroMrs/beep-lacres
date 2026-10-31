import { useRef } from "react";
import { X } from "lucide-react";
import { OperationsDashboard } from "@/components/OperationsDashboard";
import { DateInput } from "@/components/DateInput";
import { todayISO } from "@/lib/dates";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { MasterData } from "@/types/domain";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { createOrder, listMasterData } from "@/services/api";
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

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      {children}
      {error && <div className="mt-1 text-xs text-danger">{error}</div>}
    </label>
  );
}

function NewOrder() {
  const nav = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const actor = useActor();
  const [catalog, setCatalog] = useState<MasterData[]>([]);
  useEffect(() => {
    listMasterData()
      .then(setCatalog)
      .catch(() => {});
  }, []);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { data: todayISO() },
  });

  async function onSubmit(v: Form) {
    try {
      const order = await createOrder({ ...v, placa: v.placa.toUpperCase() }, actor);
      toast.success(`Ordem ${order.code} criada`);
      nav({ to: "/orders/$id/seals", params: { id: order.id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    }
  }

  const inputCls =
    "w-full rounded-md border border-panel-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-brand focus:outline-none";

  if (!["lideranca", "admin"].includes(actor.profile))
    return (
      <AppShell>
        <div className="notice">Somente liderança e administrador podem criar ordens.</div>
      </AppShell>
    );

  return (
    <AppShell>
      <OperationsDashboard embedded />
      <dialog
        aria-labelledby="new-order-title"
        ref={dialog}
        className="native-modal new-order-dialog"
        onCancel={() => nav({ to: "/" })}
      >
        <div className="new-order-header">
          <div>
            <span className="eyebrow">PREPARAÇÃO DO CARREGAMENTO</span>
            <h1 id="new-order-title">Cadastrar Nova Ordem de Produção</h1>
            <p className="page-description">
              Preencha os dados da ordem para iniciar o cadastro dos lacres.
            </p>
          </div>
          <button
            type="button"
            className="secondary-button"
            aria-label="Fechar cadastro"
            onClick={() => nav({ to: "/" })}
          >
            <X size={19} />
          </button>
        </div>
        {(["destino", "transportadora", "tanque", "produto"] as const).map((category) => (
          <datalist key={category} id={`catalog-${category}`}>
            {catalog
              .filter((m) => m.active && m.category === category)
              .map((m) => (
                <option key={m.id} value={category === "produto" ? m.code || m.name : m.name}>
                  {m.name}
                </option>
              ))}
          </datalist>
        ))}
        <form onSubmit={handleSubmit(onSubmit)} className="new-order-form">
          <Field label="Data" error={errors.data?.message}>
            <Controller
              name="data"
              control={control}
              render={({ field }) => <DateInput {...field} required className={inputCls} />}
            />
          </Field>
          <Field label="Placa da carreta" error={errors.placa?.message}>
            <input {...register("placa")} className={inputCls} placeholder="ABC1D23" />
          </Field>
          <Field label="Destino" error={errors.destino?.message}>
            <input
              list="catalog-destino"
              {...register("destino")}
              className={inputCls}
              placeholder="Curitiba/PR"
            />
          </Field>
          <Field label="Transportadora" error={errors.transportadora?.message}>
            <input
              list="catalog-transportadora"
              {...register("transportadora")}
              className={inputCls}
            />
          </Field>
          <Field label="Tanque de origem" error={errors.tanque?.message}>
            <input list="catalog-tanque" {...register("tanque")} className={inputCls} />
          </Field>
          <Field label="Código do produto" error={errors.produtoCodigo?.message}>
            <input list="catalog-produto" {...register("produtoCodigo")} className={inputCls} />
          </Field>
          <Field label="Descrição do produto" error={errors.produtoDescricao?.message}>
            <input {...register("produtoDescricao")} className={inputCls} />
          </Field>
          <Field label="Lote" error={errors.lote?.message}>
            <input {...register("lote")} className={inputCls} />
          </Field>
          <Field label="Volume programado (L)" error={errors.volumeProgramado?.message}>
            <Controller
              name="volumeProgramado"
              control={control}
              render={({ field }) => (
                <LitersInput value={field.value} onChange={field.onChange} className={inputCls} />
              )}
            />
          </Field>
          <Field label="Observações">
            <textarea rows={2} {...register("observacoes")} className={inputCls} />
          </Field>

          <div className="md:col-span-2 flex justify-end gap-2 mt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full md:w-auto rounded-md bg-brand px-6 py-3 md:py-2 text-sm font-medium text-brand-foreground hover:bg-brand/90 disabled:opacity-50 transition active:scale-[0.98]"
            >
              Criar ordem e cadastrar lacres
            </button>
          </div>
        </form>
      </dialog>
    </AppShell>
  );
}

function LitersInput({
  value,
  onChange,
  className,
}: {
  value?: number;
  onChange: (v: number) => void;
  className: string;
}) {
  const [draft, setDraft] = useState(
    value ? value.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : "",
  );
  return (
    <input
      required
      aria-label="Volume programado em litros"
      inputMode="decimal"
      placeholder="27.000"
      className={className}
      value={draft}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^0-9,]/g, "");
        const [integer, ...decimal] = raw.split(",");
        const fraction = decimal.join("").slice(0, 2);
        const formatted = integer ? Number(integer).toLocaleString("pt-BR") : "";
        setDraft(formatted + (raw.includes(",") ? "," + fraction : ""));
        onChange(Number(integer + "." + fraction));
      }}
    />
  );
}
