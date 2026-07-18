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

export const normalizeSeal = (v: string) => v.trim().toUpperCase().replace(/\s+/g, "");

const getApiBase = () => {
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }
  const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
  if (isLocal) {
    return "http://localhost:8787/api/v1";
  }
  if (window.location.hostname === "controle-lacres.marcossoarescv.workers.dev") {
    return "https://controle-lacres-api.marcossoarescv.workers.dev/api/v1";
  }
  // Se estiver em produção e o usuário não definiu VITE_API_URL na build do Pages/Vercel,
  // tentamos assumir caminhos relativos de proxy reverso.
  return "/api/v1";
};

const API_BASE = getApiBase();

async function request(path: string, options?: RequestInit) {
  const url = `${API_BASE}${path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
  });
  const json = await response.json();
  if (!json.success) {
    throw new Error(json.error || "Erro na requisição");
  }
  return json.data || json;
}

export async function listOrders(): Promise<Order[]> {
  return request("/loading-orders");
}

export async function getOrder(id: string): Promise<Order> {
  return request(`/loading-orders/${id}`);
}

export async function listEvents(orderId?: string) {
  // Auditoria simulada para não quebrar a tela de histórico
  return [];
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

export async function createOrder(input: NewOrderInput, actor: { name: string; profile: Profile }): Promise<Order> {
  // Gera um número sequencial único para o order_number
  const randomSeq = Math.floor(Math.random() * 1000000);
  const year = new Date().getFullYear();
  const orderNumber = `CAR-${year}-${String(randomSeq).padStart(6, "0")}`;

  const result = await request("/loading-orders", {
    method: "POST",
    body: JSON.stringify({
      ...input,
      order_number: orderNumber,
      created_by: actor.name,
    }),
  });
  return getOrder(result.id);
}

export async function addExpectedSeal(
  orderId: string,
  position: SealPosition,
  rawCode: string,
  opts: { manual: boolean; justification?: string; actor: { name: string; profile: Profile } },
) {
  const code = normalizeSeal(rawCode);
  if (!code) throw new Error("Código de lacre vazio");
  
  await request(`/loading-orders/${orderId}/seals/register`, {
    method: "POST",
    body: JSON.stringify({
      position,
      seal_number: code,
      entry_method: opts.manual ? "MANUAL" : "SCAN",
      status: "REGISTERED",
    }),
  });
  return getOrder(orderId);
}

export async function removeExpectedSeal(orderId: string, position: SealPosition, actor: { name: string; profile: Profile }) {
  await request(`/loading-orders/${orderId}/seals/${position}`, {
    method: "DELETE",
  });
  return getOrder(orderId);
}

export async function releaseForProduction(orderId: string, actor: { name: string; profile: Profile }) {
  await request(`/loading-orders/${orderId}`, {
    method: "PATCH",
    body: JSON.stringify({
      status: "aguardando_conferencia_inicial",
    }),
  });
  return getOrder(orderId);
}

export async function verifyInitialSeal(orderId: string, rawCode: string, actor: { name: string; profile: Profile }) {
  const code = normalizeSeal(rawCode);
  await request(`/loading-orders/${orderId}/seals/verify`, {
    method: "POST",
    body: JSON.stringify({
      seal_number: code,
      checked_by: actor.name,
    }),
  });
  return getOrder(orderId);
}

export async function answerChecklist(
  orderId: string,
  itemId: string,
  answer: ChecklistAnswer,
  observation: string | undefined,
  actor: { name: string; profile: Profile },
) {
  await request(`/loading-orders/${orderId}/checklist/${itemId}`, {
    method: "PUT",
    body: JSON.stringify({
      response: answer,
      observation,
      answered_by: actor.name,
    }),
  });
  return getOrder(orderId);
}

export async function approveChecklistException(orderId: string, itemId: string, actor: { name: string; profile: Profile }) {
  await request(`/loading-orders/${orderId}/checklist/approve-exception`, {
    method: "POST",
    body: JSON.stringify({
      response_id: itemId,
      approved_by: actor.name,
      approval_reason: "Aprovado via Auditoria",
    }),
  });
  return getOrder(orderId);
}

export async function finalizeChecklist(
  orderId: string,
  extras: any,
  actor: { name: string; profile: Profile },
) {
  await request(`/loading-orders/${orderId}`, {
    method: "PATCH",
    body: JSON.stringify({
      status: "aguardando_lacres_inferiores",
    }),
  });
  return getOrder(orderId);
}

export async function applySeal(
  orderId: string,
  position: SealPosition,
  rawCode: string,
  actor: { name: string; profile: Profile },
) {
  const code = normalizeSeal(rawCode);
  await request(`/loading-orders/${orderId}/seals/apply`, {
    method: "POST",
    body: JSON.stringify({
      position,
      seal_number: code,
      applied_by: actor.name,
    }),
  });
  return getOrder(orderId);
}

export async function leadershipRelease(
  orderId: string,
  data: Omit<LeadershipRelease, "releasedAt">,
  actor: { name: string; profile: Profile },
) {
  await request(`/loading-orders/${orderId}/leadership-release`, {
    method: "POST",
    body: JSON.stringify({
      leader_id: actor.name,
      trailer_confirmed: data.carretaCorreta ? 1 : 0,
      tank_confirmed: data.tanqueCorreto ? 1 : 0,
      product_confirmed: data.produtoCorreto ? 1 : 0,
      lot_confirmed: data.loteCorreto ? 1 : 0,
      line_confirmed: data.linhaConectada ? 1 : 0,
      maneuvers_confirmed: data.manobrasOK ? 1 : 0,
      valves_confirmed: data.valvulasOK ? 1 : 0,
      safe_condition_confirmed: data.condicaoSegura ? 1 : 0,
      loto_removed: data.lotoRemovido ? 1 : 0,
      observation: data.observation || "",
    }),
  });
  return getOrder(orderId);
}

export async function startLoading(orderId: string, actor: { name: string; profile: Profile }) {
  await request(`/loading-orders/${orderId}/start-loading`, {
    method: "POST",
  });
  return getOrder(orderId);
}

export async function finishLoading(
  orderId: string,
  data: { volumeLoaded: number; occurrences?: string; observation?: string },
  actor: { name: string; profile: Profile },
) {
  await request(`/loading-orders/${orderId}/finish-loading`, {
    method: "POST",
    body: JSON.stringify({
      loaded_volume_liters: data.volumeLoaded,
    }),
  });
  return getOrder(orderId);
}

export async function saveDriver(orderId: string, data: DriverInfo, actor: { name: string; profile: Profile }) {
  await request(`/loading-orders/${orderId}/departure`, {
    method: "POST",
    body: JSON.stringify({
      driver_name: data.name,
      document_type: "RG",
      document_number: data.document,
      departure_date: data.exitDate,
      departure_time: data.exitTime,
    }),
  });
  await request(`/loading-orders/${orderId}/finalize`, {
    method: "POST",
  });
  return getOrder(orderId);
}

export async function cancelOrder(orderId: string, justification: string, actor: { name: string; profile: Profile }) {
  await request(`/loading-orders/${orderId}`, {
    method: "PATCH",
    body: JSON.stringify({
      status: "cancelado",
    }),
  });
  return getOrder(orderId);
}

export async function unblock(orderId: string, target: OrderStatus, justification: string, actor: { name: string; profile: Profile }) {
  await request(`/loading-orders/${orderId}`, {
    method: "PATCH",
    body: JSON.stringify({
      status: target,
    }),
  });
  return getOrder(orderId);
}

export const positionsProgress = {
  bottom: BOTTOM_POSITIONS,
  top: TOP_POSITIONS,
  all: ALL_POSITIONS,
};
