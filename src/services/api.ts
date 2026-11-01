import { loadOrder, publishOrder, invalidateOrder } from "./orderCache";
import type {
  Order,
  OrderStatus,
  SealPosition,
  Profile,
  ChecklistAnswer,
  LeadershipRelease,
  DriverInfo,
  User,
  MasterData,
  AuditEvent,
  PauseReason,
  SealColor,
} from "@/types/domain";

export const normalizeSeal = (v: string) => v.trim().toUpperCase().replace(/\s+/g, "");

const SUPABASE_API_URL = "https://eykooxgvszsxscztoksi.supabase.co/functions/v1/api/v1";

const getApiBase = () => {
  const envUrl = import.meta.env.VITE_API_URL;
  if (
    envUrl &&
    envUrl !== "/api/v1" &&
    !envUrl.includes("controle-lacres-api.marcossoarescv.workers.dev")
  ) {
    return envUrl;
  }
  return SUPABASE_API_URL;
};

const API_BASE = getApiBase();

let masterApproval: Promise<string | null> | null = null;
function askMasterPassword(): Promise<string | null> {
  if (!masterApproval)
    masterApproval = new Promise<string | null>((resolve) => {
      window.dispatchEvent(new CustomEvent("lacres:master-request", { detail: { resolve } }));
    }).finally(() => {
      masterApproval = null;
    });
  return masterApproval;
}

export async function request(path: string, options?: RequestInit, retry = true): Promise<any> {
  const session = typeof window !== "undefined" ? sessionStorage.getItem("lacres.session") : null;
  const master = typeof window !== "undefined" ? sessionStorage.getItem("lacres.master") : null;
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(session ? { Authorization: `Bearer ${session}` } : {}),
      ...(master ? { "X-Master-Token": master } : {}),
      ...options?.headers,
    },
  });
  const json = await response.json();
  if (json.code === "MASTER_REQUIRED" && retry) {
    const pin = await askMasterPassword();
    if (!pin) throw new Error("Ação cancelada. A confirmação de senha é obrigatória.");
    const unlocked = await request(
      "/auth/unlock",
      { method: "POST", body: JSON.stringify({ pin }) },
      false,
    );
    sessionStorage.setItem("lacres.master", unlocked.token);
    return request(path, options, false);
  }
  if (
    json.code === "LOGIN_REQUIRED" &&
    typeof window !== "undefined" &&
    session === sessionStorage.getItem("lacres.session")
  )
    window.dispatchEvent(new Event("lacres:session-expired"));
  const mutation =
    options?.method && options.method !== "GET" && /^\/loading-orders(?:\/|$)/.test(path);
  if (mutation && typeof window !== "undefined") {
    const scope = session || "guest";
    if (json.data?.order) publishOrder(json.data.order, scope);
    else {
      const id = json.data?.id || path.match(/^\/loading-orders\/([^/]+)/)?.[1];
      if (id) invalidateOrder(id, scope);
    }
  }
  if (!response.ok || !json.success) throw new Error(json.error || "Erro na requisição");
  return json.data ?? json;
}

export async function listOrders(activeOnly = false): Promise<Order[]> {
  return request(`/loading-orders${activeOnly ? "?active=true" : ""}`);
}

export async function getOrder(id: string): Promise<Order> {
  return loadOrder(id, () => request(`/loading-orders/${id}`));
}

export async function listEvents(orderId?: string): Promise<AuditEvent[]> {
  return request(`/audit${orderId ? `?orderId=${encodeURIComponent(orderId)}` : ""}`);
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

export async function createOrder(
  input: NewOrderInput,
  actor: { name: string; profile: Profile },
): Promise<Order> {
  const result = await request("/loading-orders", {
    method: "POST",
    body: JSON.stringify({
      ...input,
      created_by: actor.name,
    }),
  });
  return getOrder(result.id);
}

export async function addExpectedSeal(
  orderId: string,
  rawCode: string,
  opts: { entryMethod: "KEYBOARD" | "CAMERA"; actor: { name: string; profile: Profile } },
) {
  const code = normalizeSeal(rawCode);
  if (!code) throw new Error("Código de lacre vazio");
  await request(`/loading-orders/${orderId}/seals/register`, {
    method: "POST",
    body: JSON.stringify({ seal_number: code, entry_method: opts.entryMethod }),
  });
  return getOrder(orderId);
}

export async function removeExpectedSeal(
  orderId: string,
  position: SealPosition,
  actor: { name: string; profile: Profile },
) {
  await request(`/loading-orders/${orderId}/seals/${position}`, {
    method: "DELETE",
  });
  return getOrder(orderId);
}

export async function releaseForProduction(
  orderId: string,
  actor: { name: string; profile: Profile },
) {
  await request(`/loading-orders/${orderId}`, {
    method: "PATCH",
    body: JSON.stringify({
      status: "aguardando_conferencia_inicial",
    }),
  });
  return getOrder(orderId);
}

export async function verifyInitialSeal(
  orderId: string,
  rawCode: string,
  actor: { name: string; profile: Profile },
) {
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

export async function finalizeChecklist(
  orderId: string,
  extras: any,
  actor: { name: string; profile: Profile },
) {
  await request(`/loading-orders/${orderId}`, {
    method: "PATCH",
    body: JSON.stringify({
      status: "aguardando_lacres_inferiores",
      extras,
    }),
  });
  return getOrder(orderId);
}

export async function applySeal(
  orderId: string,
  rawCode: string,
  _actor: { name: string; profile: Profile },
) {
  await request(`/loading-orders/${orderId}/seals/apply`, {
    method: "POST",
    body: JSON.stringify({ seal_number: normalizeSeal(rawCode) }),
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

export async function startLoading(
  orderId: string,
  actor: { name: string; profile: Profile },
  observation?: string,
) {
  await request(`/loading-orders/${orderId}/start-loading`, {
    method: "POST",
    body: JSON.stringify({ observation }),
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
      occurrences: data.occurrences,
      observation: data.observation,
    }),
  });
  return getOrder(orderId);
}

export async function saveDriver(
  orderId: string,
  data: DriverInfo,
  actor: { name: string; profile: Profile },
) {
  await request(`/loading-orders/${orderId}/departure`, {
    method: "POST",
    body: JSON.stringify({
      driver_name: data.name,
      document_type: "RG",
      document_number: data.document,
    }),
  });
  return getOrder(orderId);
}

export async function cancelOrder(
  orderId: string,
  justification: string,
  actor: { name: string; profile: Profile },
) {
  await request(`/loading-orders/${orderId}`, {
    method: "PATCH",
    body: JSON.stringify({
      status: "cancelado",
      justification,
    }),
  });
  return getOrder(orderId);
}

export async function unblock(
  orderId: string,
  _target: OrderStatus,
  justification: string,
  _actor: { name: string; profile: Profile },
) {
  await request(`/loading-orders/${orderId}/unblock`, {
    method: "POST",
    body: JSON.stringify({ justification }),
  });
  return getOrder(orderId);
}

export const listUsers = (): Promise<User[]> => request("/users");
export const createUser = (data: {
  name: string;
  username: string;
  profile: Profile;
  password: string;
}): Promise<User> => request("/users", { method: "POST", body: JSON.stringify(data) });
export const updateUser = (data: User & { password?: string }): Promise<User> =>
  request(`/users/${data.id}`, { method: "PATCH", body: JSON.stringify(data) });
export const listMasterData = (): Promise<MasterData[]> => request("/master-data");
export const saveMasterData = (data: Partial<MasterData>): Promise<MasterData> =>
  request(`/master-data${data.id ? `/${data.id}` : ""}`, {
    method: data.id ? "PATCH" : "POST",
    body: JSON.stringify(data),
  });
export async function deleteUser(id: string): Promise<void> {
  await request(`/users/${id}`, { method: "DELETE" });
}
export async function deleteSealColor(id: string): Promise<void> {
  await request(`/seal-colors/${id}`, { method: "DELETE" });
}
export async function deleteMasterData(id: string): Promise<void> {
  await request(`/master-data/${id}`, { method: "DELETE" });
}
export async function deleteOrder(orderId: string): Promise<void> {
  await request(`/loading-orders/${orderId}`, {
    method: "DELETE",
  });
}

export async function verifyGateSeal(id: string, code: string): Promise<Order> {
  await request(`/loading-orders/${id}/gate-check`, {
    method: "POST",
    body: JSON.stringify({ seal_number: normalizeSeal(code) }),
  });
  return getOrder(id);
}

export async function finalizeOrder(id: string): Promise<Order> {
  await request(`/loading-orders/${id}/finalize`, { method: "POST" });
  return getOrder(id);
}

export async function saveHygieneDate(id: string, date: string): Promise<Order> {
  await request(`/loading-orders/${id}/hygiene`, {
    method: "POST",
    body: JSON.stringify({ date }),
  });
  return getOrder(id);
}
export async function pauseLoading(
  id: string,
  reason: PauseReason,
  observation?: string,
): Promise<Order> {
  await request(`/loading-orders/${id}/pause-loading`, {
    method: "POST",
    body: JSON.stringify({ reason, observation }),
  });
  return getOrder(id);
}
export async function resumeLoading(id: string, observation?: string): Promise<Order> {
  await request(`/loading-orders/${id}/resume-loading`, {
    method: "POST",
    body: JSON.stringify({ observation }),
  });
  return getOrder(id);
}

export const listSealColors = (): Promise<SealColor[]> => request("/seal-colors");
export const saveSealColor = (color: Partial<SealColor>): Promise<SealColor> =>
  request(`/seal-colors${color.id ? `/${color.id}` : ""}`, {
    method: color.id ? "PATCH" : "POST",
    body: JSON.stringify(color),
  });
export async function selectSealColor(id: string, colorId: string): Promise<Order> {
  await request(`/loading-orders/${id}/seal-color`, {
    method: "POST",
    body: JSON.stringify({ color_id: colorId }),
  });
  return getOrder(id);
}
