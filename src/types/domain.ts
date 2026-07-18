export type Profile = "cadastro" | "operador" | "lideranca" | "admin" | "consulta";

export type SealPosition =
  | "SAIDA_1"
  | "SAIDA_2"
  | "SAIDA_3"
  | "SAIDA_4"
  | "BOCA_1"
  | "BOCA_2"
  | "BOCA_3";

export const BOTTOM_POSITIONS: SealPosition[] = ["SAIDA_1", "SAIDA_2", "SAIDA_3", "SAIDA_4"];
export const TOP_POSITIONS: SealPosition[] = ["BOCA_1", "BOCA_2", "BOCA_3"];
export const ALL_POSITIONS: SealPosition[] = [...BOTTOM_POSITIONS, ...TOP_POSITIONS];

export const POSITION_LABELS: Record<SealPosition, string> = {
  SAIDA_1: "Saída 1",
  SAIDA_2: "Saída 2",
  SAIDA_3: "Saída 3",
  SAIDA_4: "Saída 4",
  BOCA_1: "Boca 1",
  BOCA_2: "Boca 2",
  BOCA_3: "Boca 3",
};

export type OrderStatus =
  | "rascunho"
  | "aguardando_cadastro_lacres"
  | "aguardando_conferencia_inicial"
  | "aguardando_checklist"
  | "aguardando_lacres_inferiores"
  | "aguardando_lideranca"
  | "liberado_para_carregamento"
  | "em_carregamento"
  | "aguardando_lacres_superiores"
  | "aguardando_motorista"
  | "finalizado"
  | "bloqueado_divergencia"
  | "bloqueado_checklist"
  | "cancelado";

export interface ExpectedSeal {
  position: SealPosition;
  code: string;
  createdAt: string;
  createdBy: string;
  manual: boolean;
  justification?: string;
}

export interface VerifiedSeal {
  code: string;
  verifiedAt: string;
  verifiedBy: string;
}

export interface AppliedSeal {
  position: SealPosition;
  code: string;
  appliedAt: string;
  appliedBy: string;
}

export type ChecklistAnswer = "sim" | "nao" | "na";

export interface ChecklistItemDef {
  id: string;
  label: string;
  allowNA?: boolean;
}

export interface ChecklistResponse {
  itemId: string;
  answer: ChecklistAnswer;
  observation?: string;
  answeredAt: string;
  answeredBy: string;
  exceptionApprovedBy?: string;
  exceptionApprovedAt?: string;
}

export interface ChecklistData {
  responses: ChecklistResponse[];
  inmetroInspection?: string;
  inmetroDate?: string;
  inmetroNext?: string;
  hygieneCertDate?: string;
  hygieneCertValidity?: string;
  approvedAt?: string;
  approvedBy?: string;
}

export interface LeadershipRelease {
  carretaCorreta: boolean;
  tanqueCorreto: boolean;
  produtoCorreto: boolean;
  loteCorreto: boolean;
  linhaConectada: boolean;
  manobrasOK: boolean;
  valvulasOK: boolean;
  condicaoSegura: boolean;
  lotoRemovido: boolean;
  leaderName: string;
  leaderRE: string;
  pin: string;
  observation?: string;
  releasedAt: string;
}

export interface LoadingRecord {
  startedAt?: string;
  startedBy?: string;
  finishedAt?: string;
  finishedBy?: string;
  volumeLoaded?: number;
  occurrences?: string;
  observation?: string;
}

export interface DriverInfo {
  name: string;
  document: string;
  exitDate: string;
  exitTime: string;
  docsReceived: boolean;
  driverSignature?: string; // base64 PNG
  operatorSignature?: string;
  finalizedAt?: string;
  finalizedBy?: string;
}

export interface Order {
  id: string; // uuid
  code: string; // CAR-2026-000042
  createdAt: string;
  createdBy: string;
  status: OrderStatus;
  // Dados
  data: string;
  placa: string;
  destino: string;
  transportadora: string;
  tanque: string;
  produtoCodigo: string;
  produtoDescricao: string;
  lote: string;
  volumeProgramado: number;
  observacoes?: string;
  // Fluxo
  expectedSeals: ExpectedSeal[];
  verifiedSeals: VerifiedSeal[];
  appliedSeals: AppliedSeal[];
  checklist: ChecklistData;
  release?: LeadershipRelease;
  loading: LoadingRecord;
  driver?: DriverInfo;
  blockReason?: string;
}

export interface AuditEvent {
  id: string;
  at: string;
  user: string;
  profile: Profile;
  orderId?: string;
  action: string;
  before?: unknown;
  after?: unknown;
  justification?: string;
  online: boolean;
  device: string;
}

export interface User {
  id: string;
  name: string;
  re: string;
  profile: Profile;
}
