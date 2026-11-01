import { useRef, useEffect, useState, useMemo } from "react";
import { X, SlidersHorizontal, AlertCircle, ArrowUpRight } from "lucide-react";
import { OperationsDashboard } from "@/components/OperationsDashboard";
import { DateInput } from "@/components/DateInput";
import { SearchSelect, type SearchSelectOption } from "@/components/SearchSelect";
import { todayISO } from "@/lib/dates";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { MasterData } from "@/types/domain";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { createOrder, listMasterData } from "@/services/api";
import { useActor } from "@/context/ProfileContext";

export const Route = createFileRoute("/orders/new")({
  head: () => ({ meta: [{ title: "Nova Ordem — Seal Control" }] }),
  component: NewOrder,
});

const schema = z.object({
  data: z.string().min(1, "Informe a data"),
  placa: z.string().trim().min(6, "Placa inválida").max(10),
  destino: z.string().trim().min(1, "Selecione um destino cadastrado na Base de Dados"),
  transportadora: z
    .string()
    .trim()
    .min(1, "Selecione uma transportadora cadastrada na Base de Dados"),
  tanque: z.string().trim().min(1, "Selecione um tanque cadastrado na Base de Dados"),
  produtoCodigo: z
    .string()
    .trim()
    .min(1, "Selecione um código de material cadastrado na Base de Dados"),
  produtoDescricao: z.string().trim().min(1, "Selecione um produto cadastrado na Base de Dados"),
  lote: z.string().trim().min(1, "Informe o lote"),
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
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  useEffect(() => {
    listMasterData()
      .then(setCatalog)
      .catch(() => {})
      .finally(() => setLoadingCatalog(false));
  }, []);

  const {
    register,
    control,
    setValue,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      data: todayISO(),
      destino: "",
      transportadora: "",
      tanque: "",
      produtoCodigo: "",
      produtoDescricao: "",
    },
  });

  const activeCatalog = useMemo(() => catalog.filter((m) => m.active), [catalog]);
  const destinos = useMemo(
    () => activeCatalog.filter((m) => m.category === "destino"),
    [activeCatalog],
  );
  const transportadoras = useMemo(
    () => activeCatalog.filter((m) => m.category === "transportadora"),
    [activeCatalog],
  );
  const tanques = useMemo(
    () => activeCatalog.filter((m) => m.category === "tanque"),
    [activeCatalog],
  );
  const produtos = useMemo(
    () => activeCatalog.filter((m) => m.category === "produto"),
    [activeCatalog],
  );

  const destinoOptions = useMemo<SearchSelectOption[]>(
    () => destinos.map((m) => ({ value: m.name, label: m.name, hint: m.code })),
    [destinos],
  );
  const transportadoraOptions = useMemo<SearchSelectOption[]>(
    () => transportadoras.map((m) => ({ value: m.name, label: m.name, hint: m.code })),
    [transportadoras],
  );
  const tanqueOptions = useMemo<SearchSelectOption[]>(
    () =>
      tanques.map((m) => ({
        value: m.code || m.name,
        label: m.code && m.code !== m.name ? `${m.code} — ${m.name}` : m.name,
      })),
    [tanques],
  );
  const produtoOptions = useMemo<SearchSelectOption[]>(
    () =>
      produtos.map((m) => ({
        value: m.code || m.name,
        label: m.code ? `${m.code} — ${m.name}` : m.name,
      })),
    [produtos],
  );

  const missingCategories = useMemo(() => {
    const missing: string[] = [];
    if (destinos.length === 0) missing.push("Destinos");
    if (transportadoras.length === 0) missing.push("Transportadoras");
    if (tanques.length === 0) missing.push("Tanques");
    if (produtos.length === 0) missing.push("Produtos");
    return missing;
  }, [destinos.length, transportadoras.length, tanques.length, produtos.length]);

  const selectedProductCode = watch("produtoCodigo");

  function goToAdminBase(category?: MasterData["category"]) {
    try {
      sessionStorage.setItem("lacres.admin.tab", "base");
      if (category) sessionStorage.setItem("lacres.admin.category", category);
    } catch {
      // ignore storage errors
    }
    nav({ to: "/admin" });
  }

  async function onSubmit(v: Form) {
    // Double-check against active catalog to prevent any unregistered values
    const validDestino = destinos.some((m) => m.name === v.destino);
    const validTransportadora = transportadoras.some((m) => m.name === v.transportadora);
    const validTanque = tanques.some((m) => (m.code || m.name) === v.tanque || m.name === v.tanque);
    const validProduto = produtos.some(
      (m) => (m.code || m.name) === v.produtoCodigo || m.name === v.produtoCodigo,
    );

    if (!validDestino || !validTransportadora || !validTanque || !validProduto) {
      toast.error(
        "Destino, Transportadora, Tanque e Produto devem estar previamente cadastrados na Base de Dados.",
      );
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
              Selecione Destino, Transportadora, Tanque e Produto cadastrados na Base de Dados para
              evitar redundâncias.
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

        {/* Aviso e Atalho para Base de Dados (Cadastros) */}
        <div className="mx-7 mt-4 rounded-xl border border-panel-border bg-panel-elev/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            {missingCategories.length > 0 ? (
              <AlertCircle size={16} className="text-warn shrink-0 mt-0.5" />
            ) : (
              <SlidersHorizontal size={16} className="text-brand shrink-0 mt-0.5" />
            )}
            <div>
              <strong className="text-foreground block">
                {missingCategories.length > 0
                  ? `Faltam itens cadastrados na Base de Dados: ${missingCategories.join(", ")}`
                  : "Campos vinculados à Base de Dados (sem digitação livre)"}
              </strong>
              <span className="text-muted-foreground">
                Caso não encontre um Destino, Transportadora, Tanque ou Material, cadastre-o
                primeiro em Cadastros → Base de Dados.
              </span>
            </div>
          </div>
          {actor.profile === "admin" && (
            <button
              type="button"
              onClick={() => goToAdminBase()}
              className="secondary-button !py-1.5 !px-3 text-xs shrink-0"
            >
              <span>Ir para Cadastros</span>
              <ArrowUpRight size={13} />
            </button>
          )}
        </div>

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
            <Controller
              name="destino"
              control={control}
              render={({ field }) => (
                <SearchSelect
                  ariaLabel="Destino"
                  value={field.value}
                  options={destinoOptions}
                  onChange={(v) => field.onChange(v)}
                  disabled={loadingCatalog}
                  invalid={!!errors.destino}
                  placeholder={
                    destinos.length === 0
                      ? "Nenhum destino cadastrado — cadastre em Cadastros"
                      : "Selecione o destino…"
                  }
                  searchPlaceholder="Pesquisar destino…"
                />
              )}
            />
          </Field>

          <Field label="Transportadora" error={errors.transportadora?.message}>
            <Controller
              name="transportadora"
              control={control}
              render={({ field }) => (
                <SearchSelect
                  ariaLabel="Transportadora"
                  value={field.value}
                  options={transportadoraOptions}
                  onChange={(v) => field.onChange(v)}
                  disabled={loadingCatalog}
                  invalid={!!errors.transportadora}
                  placeholder={
                    transportadoras.length === 0
                      ? "Nenhuma transportadora cadastrada — cadastre em Cadastros"
                      : "Selecione a transportadora…"
                  }
                  searchPlaceholder="Pesquisar transportadora…"
                />
              )}
            />
          </Field>

          <Field label="Tanque de origem (TQ)" error={errors.tanque?.message}>
            <Controller
              name="tanque"
              control={control}
              render={({ field }) => (
                <SearchSelect
                  ariaLabel="Tanque de origem"
                  value={field.value}
                  options={tanqueOptions}
                  onChange={(v) => field.onChange(v)}
                  disabled={loadingCatalog}
                  invalid={!!errors.tanque}
                  placeholder={
                    tanques.length === 0
                      ? "Nenhum tanque cadastrado — cadastre em Cadastros"
                      : "Selecione o tanque (TQ)…"
                  }
                  searchPlaceholder="Pesquisar tanque…"
                />
              )}
            />
          </Field>

          <Field label="Código do material / produto" error={errors.produtoCodigo?.message}>
            <SearchSelect
              ariaLabel="Código do material"
              value={selectedProductCode}
              options={produtoOptions}
              disabled={loadingCatalog}
              invalid={!!errors.produtoCodigo}
              placeholder={
                produtos.length === 0
                  ? "Nenhum produto cadastrado — cadastre em Cadastros"
                  : "Selecione o material…"
              }
              searchPlaceholder="Pesquisar código ou descrição…"
              onChange={(val) => {
                setValue("produtoCodigo", val, { shouldValidate: true });
                const found = produtos.find((p) => (p.code || p.name) === val);
                setValue("produtoDescricao", found ? found.name : "", { shouldValidate: true });
              }}
            />
          </Field>
          <Field label="Descrição do produto (automático)" error={errors.produtoDescricao?.message}>
            <input
              {...register("produtoDescricao")}
              readOnly
              className={`${inputCls} bg-panel-elev/60 cursor-not-allowed`}
              placeholder="Preenchido automaticamente ao selecionar o código do material"
            />
          </Field>

          <Field label="Lote" error={errors.lote?.message}>
            <input {...register("lote")} className={inputCls} placeholder="Ex: B12345674" />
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
              disabled={isSubmitting || missingCategories.length > 0}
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
