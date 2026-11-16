import type { OrderStatus, Profile } from "@/types/domain";

export const STATUS_LABELS: Record<OrderStatus, string> = {
  rascunho: "Rascunho",
  aguardando_cadastro_lacres: "Aguardando cadastro dos lacres",
  aguardando_conferencia_inicial: "Aguardando conferência inicial",
  aguardando_checklist: "Aguardando checklist",
  aguardando_lacres_inferiores: "Aguardando lacres inferiores",
  aguardando_lideranca: "Aguardando liderança",
  liberado_para_carregamento: "Liberado para carregamento",
  em_carregamento: "Em carregamento",
  carregamento_pausado: "Carregamento pausado",
  aguardando_lacres_superiores: "Aguardando lacres superiores",
  aguardando_motorista: "Motorista e portaria",
  aguardando_portaria: "Motorista e portaria",
  finalizado: "Finalizado",
  bloqueado_divergencia: "Bloqueado por divergência",
  bloqueado_checklist: "Bloqueado por checklist",
  cancelado: "Cancelado",
};

export const STATUS_TONES: Record<OrderStatus, "muted" | "info" | "warn" | "success" | "danger"> = {
  rascunho: "muted",
  aguardando_cadastro_lacres: "info",
  aguardando_conferencia_inicial: "info",
  aguardando_checklist: "info",
  aguardando_lacres_inferiores: "info",
  aguardando_lideranca: "warn",
  liberado_para_carregamento: "success",
  em_carregamento: "warn",
  carregamento_pausado: "warn",
  aguardando_lacres_superiores: "info",
  aguardando_motorista: "info",
  aguardando_portaria: "warn",
  finalizado: "success",
  bloqueado_divergencia: "danger",
  bloqueado_checklist: "danger",
  cancelado: "muted",
};

export const STATUS_FLOW: OrderStatus[] = [
  "rascunho",
  "aguardando_cadastro_lacres",
  "aguardando_conferencia_inicial",
  "aguardando_checklist",
  "aguardando_lacres_inferiores",
  "aguardando_lideranca",
  "liberado_para_carregamento",
  "em_carregamento",
  "aguardando_lacres_superiores",
  "aguardando_portaria",
  "finalizado",
];

/**
 * Ordem hierárquica oficial de níveis de acesso:
 * 1. Administrador / Supervisor
 * 2. Liderança
 * 3. Operador
 * 4. Portaria
 */
export const PROFILE_ORDER: Profile[] = ["admin", "lideranca", "operador", "portaria"];

export const PROFILE_RANK: Record<Profile, number> = {
  admin: 0,
  lideranca: 1,
  operador: 2,
  portaria: 3,
  consulta: 4,
};

export const PROFILE_LABELS: Record<Profile, string> = {
  admin: "Administrador / Supervisor",
  lideranca: "Liderança",
  operador: "Operador",
  portaria: "Portaria",
  consulta: "Consulta / Auditoria",
};

export const ACTIVE_PROFILE_ENTRIES: [Profile, string][] = [
  ["admin", "Administrador / Supervisor"],
  ["lideranca", "Liderança"],
  ["operador", "Operador"],
  ["portaria", "Portaria"],
];

export function sortUsersByLevel<T extends { profile: Profile; id?: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const rankDiff = (PROFILE_RANK[a.profile] ?? 99) - (PROFILE_RANK[b.profile] ?? 99);
    if (rankDiff !== 0) return rankDiff;
    return 0;
  });
}

export const DEFAULT_CHECKLIST = [
  { id: "1", label: "Verificação da placa de inspeção" },
  { id: "2", label: "A carreta possui corta-chamas" },
  { id: "3", label: "A carreta está aterrada" },
  { id: "4", label: "A válvula do dique de contenção está fechada" },
  { id: "5", label: "Não existem anormalidades externas" },
  { id: "6", label: "A carreta está com os calços instalados" },
  { id: "7", label: "O interior do tanque foi verificado" },
  { id: "8", label: "O tanque está vazio ou devidamente esgotado", allowNA: true },
  { id: "9", label: "O piso está em boas condições e nivelado" },
  { id: "10", label: "O certificado de higienização está válido" },
  { id: "11", label: "Os registros de saída estão fechados" },
  { id: "12", label: "A carreta está em condições de ser carregada" },
];

export const PAUSE_REASONS = {
  almoco: "Almoço",
  troca_turno: "Troca de turno",
  fim_expediente: "Fim de expediente",
  manutencao: "Manutenção",
  outro: "Outro motivo",
} as const;
export const LOADING_EVENT_LABELS = {
  inicio: "Início do carregamento",
  pausa: "Pausa",
  retomada: "Retomada do carregamento",
  finalizacao: "Fim do carregamento",
} as const;

export const STAGE_LABELS: Record<string, string> = {
  create: "Cadastro da ordem",
  register: "Cadastro dos lacres",
  release: "Liberação para conferência",
  verify: "Conferência inicial",
  checklist: "Checklist da carreta",
  apply: "Aplicação dos lacres",
  inferior: "Lacres inferiores (Saídas)",
  superior: "Lacres superiores (Bocas)",
  leadership: "Liberação da liderança",
  start: "Início do carregamento",
  pause: "Pausa do carregamento",
  resume: "Retomada do carregamento",
  finish: "Conclusão do carregamento",
  driver: "Identificação do motorista",
  gate: "Conferência da portaria",
  finalize: "Liberação final da saída",
};

export function formatStageName(stage?: string | null): string {
  if (!stage) return "";
  const key = stage.trim().toLowerCase();
  return STAGE_LABELS[key] || stage;
}

export function formatBlockReason(reason?: string | null): string | undefined {
  if (!reason) return undefined;
  return reason
    .replace(/\bna etapa verify\b/gi, "na etapa de Conferência inicial")
    .replace(/\bna etapa apply\b/gi, "na etapa de Aplicação dos lacres")
    .replace(/\bna etapa gate\b/gi, "na etapa de Conferência da portaria")
    .replace(/\bna etapa checklist\b/gi, "na etapa de Checklist da carreta")
    .replace(/\bna etapa leadership\b/gi, "na etapa de Liberação da liderança")
    .replace(/\bna etapa register\b/gi, "na etapa de Cadastro dos lacres");
}

