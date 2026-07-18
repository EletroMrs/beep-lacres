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
  aguardando_lacres_superiores: "Aguardando lacres superiores",
  aguardando_motorista: "Aguardando motorista",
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
  aguardando_lacres_superiores: "info",
  aguardando_motorista: "info",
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
  "aguardando_motorista",
  "finalizado",
];

export const PROFILE_LABELS: Record<Profile, string> = {
  cadastro: "Cadastro / Expedição",
  operador: "Operador",
  lideranca: "Liderança",
  admin: "Administrador",
  consulta: "Consulta / Auditoria",
};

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
