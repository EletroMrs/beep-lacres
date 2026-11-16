export type Profile = "portaria" | "operador" | "lideranca" | "admin" | "consulta";

// Stable internal record keys, not physical positions or lower/upper assignments.
export type SealPosition = "SAIDA_1" | "SAIDA_2" | "SAIDA_3" | "BOCA_1" | "BOCA_2" | "BOCA_3";

export const ALL_POSITIONS: SealPosition[] = [
  "SAIDA_1",
  "SAIDA_2",
  "SAIDA_3",
  "BOCA_1",
  "BOCA_2",
  "BOCA_3",
];

export const POSITION_LABELS: Record<SealPosition, string> = {
  SAIDA_1: "Lacre 1",
  SAIDA_2: "Lacre 2",
  SAIDA_3: "Lacre 3",
  BOCA_1: "Lacre 4",
  BOCA_2: "Lacre 5",
  BOCA_3: "Lacre 6",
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
  | "carregamento_pausado"
  | "aguardando_lacres_superiores"
  | "aguardando_motorista"
  | "aguardando_portaria"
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
  position?: SealPosition;
  code: string;
  verifiedAt: string;
  verifiedBy: string;
}

export interface AppliedSeal {
  stage: "inferior" | "superior";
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
  exceptionReason?: string;
}

export interface ChecklistData {
  responses: ChecklistResponse[];
  hygieneCertNumber?: string;
  inmetroInspection?: string;
  inmetroDate?: string;
  inmetroNext?: string;
  hygieneCertDate?: string;
  hygieneCertValidity?: string;
  hygieneExceptionApproved?: boolean;
  hygieneExceptionBy?: string;
  hygieneExceptionReason?: string;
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
  observation?: string;
  releasedAt: string;
}

export type PauseReason = "almoco" | "troca_turno" | "fim_expediente" | "manutencao" | "outro";
export interface LoadingEvent {
  id: string;
  sequence: number;
  type: "inicio" | "pausa" | "retomada" | "finalizacao";
  user: string;
  profile: string;
  at: string;
  reason?: PauseReason;
  observation?: string;
  volumeLoaded?: number;
  occurrences?: string;
}
export interface LoadingRecord {
  events: LoadingEvent[];
  startedAt?: string;
  startedBy?: string;
  finishedAt?: string;
  finishedBy?: string;
  volumeLoaded?: number;
  occurrences?: string;
  observation?: string;
}

export interface SealColor {
  id: string;
  name: string;
  hex: string;
  active?: boolean;
}

export interface DriverInfo {
  recordedAt?: string;
  recordedBy?: string;
  name: string;
  document: string;
  exitDate?: string;
  exitTime?: string;
  docsReceived?: boolean;
  driverSignature?: string; // base64 PNG
  operatorSignature?: string;
  finalizedAt?: string;
  finalizedBy?: string;
}

export interface Order {
  id: string; // uuid
  updatedAt?: string;
  statusChangedAt?: string;
  finalizedAt?: string;
  finalizedBy?: string;
  sealColor?: SealColor;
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
  blockType?: string;
  blockedFrom?: OrderStatus;
  gateChecks: { position: SealPosition; code: string; checkedBy: string; checkedAt: string }[];
  gateFinishedAt?: string;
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
  active: boolean;
  id: string;
  name: string;
  username: string;
  profile: Profile;
}

export interface MasterData {
  id: string;
  category: "transportadora" | "destino" | "tanque" | "produto";
  name: string;
  code?: string;
  active: boolean;
}
