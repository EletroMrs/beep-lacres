import type {
  Order,
  OrderStatus,
  ExpectedSeal,
  SealPosition,
  Profile,
  ChecklistAnswer,
  LeadershipRelease,
  DriverInfo,
} from "@/types/domain";
import { ALL_POSITIONS, BOTTOM_POSITIONS, TOP_POSITIONS } from "@/types/domain";
import * as db from "./mockApi";
import { logEvent } from "./audit";
import { enqueue } from "./offlineQueue";
import { DEFAULT_CHECKLIST } from "@/config/status";

export const normalizeSeal = (v: string) => v.trim().toUpperCase().replace(/\s+/g, "");

export async function listOrders() {
  return db.listOrders();
}
export async function getOrder(id: string) {
  return db.getOrder(id);
}
export async function listEvents(orderId?: string) {
  return db.listEvents(orderId);
}

async function currentYearCode() {
  const year = new Date().getFullYear();
  const seq = await db.nextOrderSequence();
  return `CAR-${year}-${String(seq).padStart(6, "0")}`;
}

export interface NewOrderInput {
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
}

export async function createOrder(input: NewOrderInput, actor: { name: string; profile: Profile }) {
  const code = await currentYearCode();
  const order: Order = {
    id: crypto.randomUUID(),
    code,
    createdAt: new Date().toISOString(),
    createdBy: actor.name,
    status: "aguardando_cadastro_lacres",
    ...input,
    expectedSeals: [],
    verifiedSeals: [],
    appliedSeals: [],
    checklist: { responses: [] },
    loading: {},
  };
  await db.putOrder(order);
  await logEvent({ user: actor.name, profile: actor.profile, orderId: order.id, action: "order.create", after: order });
  await enqueue("order.create", { id: order.id });
  return order;
}

async function mustGet(id: string) {
  const o = await db.getOrder(id);
  if (!o) throw new Error("Ordem não encontrada");
  return o;
}

async function isCodeUsedElsewhere(code: string, excludeOrderId: string) {
  const orders = await db.listOrders();
  return orders.some(
    (o) => o.id !== excludeOrderId && o.expectedSeals.some((s) => s.code === code),
  );
}

export async function addExpectedSeal(
  orderId: string,
  position: SealPosition,
  rawCode: string,
  opts: { manual: boolean; justification?: string; actor: { name: string; profile: Profile } },
) {
  const code = normalizeSeal(rawCode);
  if (!code) throw new Error("Código vazio");
  if (opts.manual && !opts.justification?.trim()) throw new Error("Justificativa obrigatória para digitação manual");
  const order = await mustGet(orderId);
  if (order.expectedSeals.some((s) => s.position === position)) throw new Error("Posição já preenchida");
  if (order.expectedSeals.some((s) => s.code === code)) throw new Error("Lacre já utilizado nesta ordem");
  if (await isCodeUsedElsewhere(code, orderId)) throw new Error("Lacre já utilizado em outra ordem");
  const seal: ExpectedSeal = {
    position,
    code,
    createdAt: new Date().toISOString(),
    createdBy: opts.actor.name,
    manual: opts.manual,
    justification: opts.justification,
  };
  order.expectedSeals.push(seal);
  await db.putOrder(order);
  await logEvent({
    user: opts.actor.name,
    profile: opts.actor.profile,
    orderId,
    action: "seal.expected.add",
    after: seal,
    justification: opts.justification,
  });
  await enqueue("seal.expected.add", { orderId, seal });
  return order;
}

export async function removeExpectedSeal(orderId: string, position: SealPosition, actor: { name: string; profile: Profile }) {
  const order = await mustGet(orderId);
  const before = order.expectedSeals.find((s) => s.position === position);
  order.expectedSeals = order.expectedSeals.filter((s) => s.position !== position);
  await db.putOrder(order);
  await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "seal.expected.remove", before });
  return order;
}

export async function releaseForProduction(orderId: string, actor: { name: string; profile: Profile }) {
  const order = await mustGet(orderId);
  if (order.expectedSeals.length !== 7) throw new Error("Cadastre os 7 lacres antes de liberar");
  order.status = "aguardando_conferencia_inicial";
  await db.putOrder(order);
  await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "order.release_production" });
  return order;
}

export async function verifyInitialSeal(orderId: string, rawCode: string, actor: { name: string; profile: Profile }) {
  const code = normalizeSeal(rawCode);
  const order = await mustGet(orderId);
  const match = order.expectedSeals.find((s) => s.code === code);
  if (!match) {
    order.status = "bloqueado_divergencia";
    order.blockReason = `Lacre ${code} não cadastrado nesta ordem (conferência inicial)`;
    await db.putOrder(order);
    await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "seal.verify.divergence", after: { code } });
    throw new Error(`Lacre ${code} não cadastrado nesta ordem. Acionar liderança.`);
  }
  if (order.verifiedSeals.some((v) => v.code === code)) throw new Error("Lacre já conferido");
  order.verifiedSeals.push({ code, verifiedAt: new Date().toISOString(), verifiedBy: actor.name });
  if (order.verifiedSeals.length === 7) order.status = "aguardando_checklist";
  await db.putOrder(order);
  await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "seal.verify.ok", after: { code } });
  return order;
}

export async function answerChecklist(
  orderId: string,
  itemId: string,
  answer: ChecklistAnswer,
  observation: string | undefined,
  actor: { name: string; profile: Profile },
) {
  const order = await mustGet(orderId);
  if (answer === "nao" && !observation?.trim()) throw new Error("Resposta 'Não' exige observação");
  order.checklist.responses = order.checklist.responses.filter((r) => r.itemId !== itemId);
  order.checklist.responses.push({
    itemId,
    answer,
    observation,
    answeredAt: new Date().toISOString(),
    answeredBy: actor.name,
  });
  if (answer === "nao") {
    order.status = "bloqueado_checklist";
    order.blockReason = `Checklist reprovado no item ${itemId}`;
  }
  await db.putOrder(order);
  await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "checklist.answer", after: { itemId, answer } });
  return order;
}

export async function approveChecklistException(orderId: string, itemId: string, actor: { name: string; profile: Profile }) {
  if (actor.profile !== "lideranca" && actor.profile !== "admin") throw new Error("Apenas liderança pode aprovar exceção");
  const order = await mustGet(orderId);
  const resp = order.checklist.responses.find((r) => r.itemId === itemId);
  if (!resp) throw new Error("Item não respondido");
  resp.exceptionApprovedAt = new Date().toISOString();
  resp.exceptionApprovedBy = actor.name;
  // Se todas as 'Não' têm aprovação, sair do bloqueio
  const stillBlocked = order.checklist.responses.some((r) => r.answer === "nao" && !r.exceptionApprovedBy);
  if (!stillBlocked && order.status === "bloqueado_checklist") {
    order.status = "aguardando_checklist";
    order.blockReason = undefined;
  }
  await db.putOrder(order);
  await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "checklist.exception", after: { itemId } });
  return order;
}

export async function finalizeChecklist(
  orderId: string,
  extras: { inmetroInspection?: string; inmetroDate?: string; inmetroNext?: string; hygieneCertDate?: string; hygieneCertValidity?: string },
  actor: { name: string; profile: Profile },
) {
  const order = await mustGet(orderId);
  const answered = order.checklist.responses.length >= DEFAULT_CHECKLIST.length;
  if (!answered) throw new Error("Responda todos os itens do checklist");
  const blocked = order.checklist.responses.some((r) => r.answer === "nao" && !r.exceptionApprovedBy);
  if (blocked) throw new Error("Existem itens 'Não' sem aprovação da liderança");
  Object.assign(order.checklist, extras);
  order.checklist.approvedAt = new Date().toISOString();
  order.checklist.approvedBy = actor.name;
  order.status = "aguardando_lacres_inferiores";
  await db.putOrder(order);
  await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "checklist.finalize" });
  return order;
}

export async function applySeal(
  orderId: string,
  position: SealPosition,
  rawCode: string,
  actor: { name: string; profile: Profile },
) {
  const code = normalizeSeal(rawCode);
  const order = await mustGet(orderId);
  const expected = order.expectedSeals.find((s) => s.position === position);
  if (!expected) throw new Error("Lacre esperado não cadastrado nesta posição");
  if (expected.code !== code) {
    order.status = "bloqueado_divergencia";
    order.blockReason = `Divergência em ${position}: esperado ${expected.code}, lido ${code}`;
    await db.putOrder(order);
    await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "seal.apply.divergence", after: { position, code, expected: expected.code } });
    throw new Error(`Divergência: esperado ${expected.code}, lido ${code}`);
  }
  if (order.appliedSeals.some((a) => a.position === position)) throw new Error("Posição já aplicada");
  order.appliedSeals.push({ position, code, appliedAt: new Date().toISOString(), appliedBy: actor.name });

  const isBottom = BOTTOM_POSITIONS.includes(position);
  const isTop = TOP_POSITIONS.includes(position);
  const bottomDone = BOTTOM_POSITIONS.every((p) => order.appliedSeals.some((a) => a.position === p));
  const topDone = TOP_POSITIONS.every((p) => order.appliedSeals.some((a) => a.position === p));

  if (isBottom && bottomDone && order.status === "aguardando_lacres_inferiores") {
    order.status = "aguardando_lideranca";
  }
  if (isTop && topDone && order.status === "aguardando_lacres_superiores") {
    order.status = "aguardando_motorista";
  }

  await db.putOrder(order);
  await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "seal.apply.ok", after: { position, code } });
  return order;
}

export async function leadershipRelease(orderId: string, data: Omit<LeadershipRelease, "releasedAt">, actor: { name: string; profile: Profile }) {
  if (actor.profile !== "lideranca" && actor.profile !== "admin") throw new Error("Apenas liderança pode liberar");
  const order = await mustGet(orderId);
  const bottomDone = BOTTOM_POSITIONS.every((p) => order.appliedSeals.some((a) => a.position === p));
  if (!bottomDone) throw new Error("Aplique os 4 lacres inferiores antes");
  if (!data.pin?.trim()) throw new Error("Informe o PIN de confirmação");
  const required: (keyof typeof data)[] = [
    "carretaCorreta","tanqueCorreto","produtoCorreto","loteCorreto",
    "linhaConectada","manobrasOK","valvulasOK","condicaoSegura","lotoRemovido",
  ];
  for (const k of required) if (!data[k]) throw new Error("Confirme todos os itens de liberação");
  order.release = { ...data, releasedAt: new Date().toISOString() };
  order.status = "liberado_para_carregamento";
  await db.putOrder(order);
  await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "leadership.release", after: order.release });
  return order;
}

export async function startLoading(orderId: string, actor: { name: string; profile: Profile }) {
  const order = await mustGet(orderId);
  if (order.status !== "liberado_para_carregamento") throw new Error("Carregamento não liberado");
  order.loading.startedAt = new Date().toISOString();
  order.loading.startedBy = actor.name;
  order.status = "em_carregamento";
  await db.putOrder(order);
  await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "loading.start" });
  return order;
}

export async function finishLoading(orderId: string, data: { volumeLoaded: number; occurrences?: string; observation?: string }, actor: { name: string; profile: Profile }) {
  const order = await mustGet(orderId);
  if (order.status !== "em_carregamento") throw new Error("Carregamento não iniciado");
  Object.assign(order.loading, data, { finishedAt: new Date().toISOString(), finishedBy: actor.name });
  order.status = "aguardando_lacres_superiores";
  await db.putOrder(order);
  await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "loading.finish", after: data });
  return order;
}

export async function saveDriver(orderId: string, data: DriverInfo, actor: { name: string; profile: Profile }) {
  const order = await mustGet(orderId);
  if (order.status !== "aguardando_motorista") throw new Error("Ordem não está aguardando motorista");
  if (!data.name || !data.document || !data.driverSignature || !data.operatorSignature) {
    throw new Error("Preencha dados e assinaturas");
  }
  order.driver = { ...data, finalizedAt: new Date().toISOString(), finalizedBy: actor.name };
  order.status = "finalizado";
  await db.putOrder(order);
  await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "order.finalize", after: { driver: data.name } });
  return order;
}

export async function cancelOrder(orderId: string, justification: string, actor: { name: string; profile: Profile }) {
  if (actor.profile !== "admin") throw new Error("Apenas administrador pode cancelar");
  if (!justification.trim()) throw new Error("Informe a justificativa");
  const order = await mustGet(orderId);
  order.status = "cancelado";
  order.blockReason = justification;
  await db.putOrder(order);
  await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "order.cancel", justification });
  return order;
}

export async function unblock(orderId: string, target: OrderStatus, justification: string, actor: { name: string; profile: Profile }) {
  if (actor.profile !== "lideranca" && actor.profile !== "admin") throw new Error("Apenas liderança pode reabrir");
  const order = await mustGet(orderId);
  order.status = target;
  order.blockReason = undefined;
  await db.putOrder(order);
  await logEvent({ user: actor.name, profile: actor.profile, orderId, action: "order.unblock", justification, after: { target } });
  return order;
}

// utilidade para telas
export const positionsProgress = {
  bottom: BOTTOM_POSITIONS,
  top: TOP_POSITIONS,
  all: ALL_POSITIONS,
};
