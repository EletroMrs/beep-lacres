import { Hono } from "hono";
import type { Bindings, Variables } from "./index";
import { getFullOrder, getOrderSummaries } from "./routes/loading-orders";

type Env = { Bindings: Bindings; Variables: Variables };
const app = new Hono<Env>();
const roles = ["admin", "lideranca", "operador", "portaria", "consulta"];
const publicUser = (u: any) => ({
  id: u.id,
  name: u.name,
  username: u.username,
  profile: u.role,
  active: u.active === 1,
});

const encoder = new TextEncoder();
async function signingKey(c: any) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(c.env.SUPABASE_SERVICE_ROLE_KEY),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}
async function masterValid(c: any, id: string) {
  try {
    const [payload, sig] = String(c.req.header("X-Master-Token") || "").split(".");
    const value = JSON.parse(atob(payload));
    if (value.id !== id || value.exp < Date.now()) return false;
    return await crypto.subtle.verify(
      "HMAC",
      await signingKey(c),
      Uint8Array.from(atob(sig), (ch) => ch.charCodeAt(0)),
      encoder.encode(payload),
    );
  } catch {
    return false;
  }
}
const roleRank: Record<string, number> = {
  admin: 0,
  lideranca: 1,
  operador: 2,
  portaria: 3,
  consulta: 4,
};
const sortByLevel = <T extends { role?: string; profile?: string }>(list: T[]) =>
  [...list].sort(
    (a, b) =>
      (roleRank[a.role || a.profile || ""] ?? 99) - (roleRank[b.role || b.profile || ""] ?? 99),
  );
app.get("/users/available", async (c) => {
  const { data, error } = await c
    .get("supabase")
    .from("users")
    .select("id,name,username,role,active")
    .eq("active", 1)
    .neq("role", "consulta")
    .order("created_at");
  if (error) throw error;
  return c.json({ success: true, data: sortByLevel(data).map(publicUser) });
});
app.post("/auth/login", async (c) => {
  const { username, password } = await c.req.json();
  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    password.length < 4 ||
    new TextEncoder().encode(password).length > 72
  )
    return c.json({ success: false, error: "Usuário ou senha inválidos." }, 401);
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  const { data, error } = await c
    .get("supabase")
    .rpc("tt_login", { p_username: username, p_password: password, p_token: token });
  if (error) throw error;
  if (!data) return c.json({ success: false, error: "Usuário ou senha inválidos." }, 401);
  return c.json({ success: true, data: { user: data, token } });
});
app.post("/auth/logout", async (c) => {
  const token = c.req.header("Authorization")?.replace(/^Bearer /, "");
  if (token) {
    const { error } = await c.get("supabase").rpc("tt_logout", { p_token: token });
    if (error) throw error;
  }
  return c.json({ success: true });
});
app.use("/*", async (c, next) => {
  const token = c.req.header("Authorization")?.replace(/^Bearer /, "");
  let actor = null;
  if (token) {
    const { data, error } = await c
      .get("supabase")
      .rpc("tt_session", { p_token: token, p_touch: c.req.method !== "GET" });
    if (error) throw error;
    actor = data;
  }
  if (token && !actor)
    return c.json(
      { success: false, code: "LOGIN_REQUIRED", error: "Sua sessão expirou. Entre novamente." },
      401,
    );
  // Only the overview list is public. It never authorizes mutations.
  if (!actor) {
    if (c.req.method === "GET" && /\/loading-orders\/?$/.test(c.req.path)) {
      c.set("actor", { id: "", name: "Visitante", username: "", role: "guest" });
      await next();
      return;
    }
    return c.json(
      {
        success: false,
        code: "LOGIN_REQUIRED",
        error: "Entre com seu usuário e senha para continuar.",
      },
      401,
    );
  }
  c.set("actor", actor);
  if (
    c.req.method !== "GET" &&
    !c.req.path.includes("/auth/") &&
    ["admin", "lideranca"].includes(actor.role) &&
    /\/unblock$/.test(c.req.path) &&
    !(await masterValid(c, actor.id))
  )
    return c.json(
      {
        success: false,
        code: "MASTER_REQUIRED",
        error: "Confirme a sua senha de usuário para desbloquear a ordem.",
      },
      403,
    );
  await next();
});
app.get("/auth/me", (c) =>
  c.json({ success: true, data: publicUser({ ...c.get("actor"), active: 1 }) }),
);
app.post("/auth/activity", (c) => c.json({ success: true }));
app.post("/auth/unlock", async (c) => {
  const { pin } = await c.req.json();
  const actor = c.get("actor");
  if (!["admin", "lideranca"].includes(actor.role))
    return c.json(
      {
        success: false,
        error: "Somente liderança ou administrador/supervisor pode desbloquear ordens.",
      },
      403,
    );
  const { data: valid, error } = await c
    .get("supabase")
    .rpc("tt_verify_password", { p_user_id: actor.id, p_password: String(pin ?? "") });
  if (error) throw error;
  if (!valid)
    return c.json(
      { success: false, error: "Senha incorreta. Digite a senha do seu usuário." },
      403,
    );
  const payload = btoa(JSON.stringify({ id: actor.id, exp: Date.now() + 15 * 60 * 1000 }));
  const signature = await crypto.subtle.sign("HMAC", await signingKey(c), encoder.encode(payload));
  return c.json({
    success: true,
    data: { token: payload + "." + btoa(String.fromCharCode(...new Uint8Array(signature))) },
  });
});
app.get("/users", async (c) => {
  if (c.get("actor").role !== "admin")
    return c.json({ success: false, error: "Acesso exclusivo do administrador." }, 403);
  const { data, error } = await c
    .get("supabase")
    .from("users")
    .select("*")
    .neq("role", "consulta")
    .order("created_at");
  if (error) throw error;
  return c.json({ success: true, data: sortByLevel(data).map(publicUser) });
});
async function saveUser(c: any) {
  if (c.get("actor").role !== "admin")
    return c.json({ success: false, error: "Acesso exclusivo do administrador/supervisor." }, 403);
  const body = await c.req.json();
  const isUpdate = Boolean(c.req.param("id"));
  const rawPwd = String(body.password ?? "").trim();
  if (!isUpdate || rawPwd.length > 0) {
    if (!/^\d{4,6}$/.test(rawPwd)) {
      return c.json(
        {
          success: false,
          error: "A senha do usuário deve conter apenas números (de 4 a 6 dígitos).",
        },
        400,
      );
    }
  }
  const { data, error } = await c.get("supabase").rpc("tt_save_user", {
    p_actor: c.get("actor").id,
    p_payload: { ...body, password: rawPwd, id: c.req.param("id") || null },
  });
  if (error)
    return c.json(
      {
        success: false,
        error: error.code === "23505" ? "Nome de usuário já cadastrado." : error.message,
      },
      400,
    );
  return c.json({ success: true, data });
}
app.post("/users", saveUser);
app.patch("/users/:id", saveUser);
app.delete("/users/:id", async (c) => {
  const actor = c.get("actor");
  if (actor.role !== "admin")
    return c.json({ success: false, error: "Acesso exclusivo do administrador/supervisor." }, 403);
  const id = c.req.param("id");
  if (id === actor.id)
    return c.json({ success: false, error: "Você não pode apagar o seu próprio usuário." }, 400);
  const db = c.get("supabase");
  const { data: target } = await db
    .from("users")
    .select("id,role,auth_id")
    .eq("id", id)
    .maybeSingle();
  if (!target) return c.json({ success: false, error: "Usuário não encontrado." }, 404);
  if (target.role === "admin") {
    const { count } = await db
      .from("users")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin")
      .eq("active", true);
    if ((count ?? 0) <= 1)
      return c.json(
        { success: false, error: "Não é possível apagar o último administrador." },
        400,
      );
  }
  const { error } = await db.from("users").delete().eq("id", id);
  if (error) {
    if (error.code === "23503")
      return c.json(
        {
          success: false,
          error:
            "Este usuário possui histórico de operações e não pode ser apagado. Desative o acesso em Editar.",
        },
        409,
      );
    throw error;
  }
  if (target.auth_id) await db.auth.admin.deleteUser(target.auth_id).catch(() => undefined);
  return c.json({ success: true });
});
app.get("/master-data", async (c) => {
  const { data, error } = await c.get("supabase").from("master_data").select("*").order("name");
  if (error) throw error;
  return c.json({ success: true, data });
});
app.post("/master-data", async (c) => {
  if (c.get("actor").role !== "admin")
    return c.json(
      { success: false, error: "Somente administrador/supervisor pode administrar cadastros." },
      403,
    );
  const b = await c.req.json();
  const trimmedName = String(b.name || "").trim();
  const trimmedCode = String(b.code || "").trim();
  if (!["transportadora", "destino", "tanque", "produto"].includes(b.category) || !trimmedName)
    return c.json({ success: false, error: "Informe tipo e nome do cadastro." }, 400);
  const { data: existing } = await c
    .get("supabase")
    .from("master_data")
    .select("id,name,code")
    .eq("category", b.category);
  const duplicate = (existing || []).find(
    (m: any) =>
      String(m.name || "")
        .trim()
        .toLowerCase() === trimmedName.toLowerCase() ||
      (trimmedCode &&
        String(m.code || "")
          .trim()
          .toLowerCase() === trimmedCode.toLowerCase()),
  );
  if (duplicate)
    return c.json(
      {
        success: false,
        error: `Este item já está cadastrado na Base de Dados (${duplicate.name}).`,
      },
      400,
    );
  const { data, error } = await c
    .get("supabase")
    .from("master_data")
    .insert({ category: b.category, name: trimmedName, code: trimmedCode || null })
    .select()
    .single();
  if (error) throw error;
  return c.json({ success: true, data }, 201);
});
app.patch("/master-data/:id", async (c) => {
  if (c.get("actor").role !== "admin")
    return c.json({ success: false, error: "Acesso não permitido." }, 403);
  const b = await c.req.json();
  if (!String(b.name || "").trim())
    return c.json({ success: false, error: "Informe o nome." }, 400);
  const { data, error } = await c
    .get("supabase")
    .from("master_data")
    .update({ name: b.name.trim(), code: b.code || null, active: !!b.active })
    .eq("id", c.req.param("id"))
    .select()
    .single();
  if (error) throw error;
  return c.json({ success: true, data });
});
app.delete("/master-data/:id", async (c) => {
  if (c.get("actor").role !== "admin")
    return c.json({ success: false, error: "Acesso não permitido." }, 403);
  const { data, error } = await c
    .get("supabase")
    .from("master_data")
    .delete()
    .eq("id", c.req.param("id"))
    .select("id");
  if (error) throw error;
  if (!data?.length) return c.json({ success: false, error: "Cadastro não encontrado." }, 404);
  return c.json({ success: true });
});
app.get("/seal-colors", async (c) => {
  const { data, error } = await c
    .get("supabase")
    .from("seal_colors")
    .select("*")
    .order("created_at");
  if (error) throw error;
  return c.json({ success: true, data });
});
async function saveColor(c: any) {
  if (c.get("actor").role !== "admin")
    return c.json(
      { success: false, error: "Somente administrador/supervisor pode administrar cores." },
      403,
    );
  const b = await c.req.json();
  if (!String(b.name || "").trim() || !/^#[0-9a-f]{6}$/i.test(b.hex || ""))
    return c.json({ success: false, error: "Informe nome e cor válidos." }, 400);
  const values = { name: b.name.trim(), hex: b.hex, active: b.active !== false };
  const db = c.get("supabase").from("seal_colors");
  const { data, error } = await (
    c.req.param("id") ? db.update(values).eq("id", c.req.param("id")) : db.insert(values)
  )
    .select()
    .single();
  if (error)
    return c.json(
      {
        success: false,
        error: error.code === "23505" ? "Esta cor já está cadastrada." : error.message,
      },
      400,
    );
  return c.json({ success: true, data });
}
app.post("/seal-colors", saveColor);
app.patch("/seal-colors/:id", saveColor);
app.delete("/seal-colors/:id", async (c) => {
  if (c.get("actor").role !== "admin")
    return c.json({ success: false, error: "Acesso não permitido." }, 403);
  const { data, error } = await c
    .get("supabase")
    .from("seal_colors")
    .delete()
    .eq("id", c.req.param("id"))
    .select("id");
  if (error) {
    if (error.code === "23503")
      return c.json(
        {
          success: false,
          error:
            "Esta cor já foi usada em ordens e não pode ser apagada. Desmarque “Disponível para novas ordens” em Editar.",
        },
        409,
      );
    throw error;
  }
  if (!data?.length) return c.json({ success: false, error: "Cor não encontrada." }, 404);
  return c.json({ success: true });
});
app.get("/audit", async (c) => {
  const orderId = c.req.query("orderId");
  const data: any[] = [];
  let offset = 0;
  while (true) {
    let query = c
      .get("supabase")
      .from("audit_logs")
      .select("*, users!audit_logs_user_id_fkey(name,role)")
      .order("created_at", { ascending: !!orderId })
      .order("id", { ascending: true })
      .range(offset, offset + 499);
    if (orderId) query = query.eq("loading_order_id", orderId);
    const result = await query;
    if (result.error) throw result.error;
    data.push(...result.data);
    if (!orderId || result.data.length < 500) break;
    offset += 500;
  }
  if (orderId)
    data.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  return c.json({
    success: true,
    data: data.map((e: any) => {
      let after: any = {};
      try {
        after = JSON.parse(e.after_json || "{}");
      } catch {}
      return {
        id: e.id,
        at: e.created_at,
        user: after.usuario || e.users?.name || e.user_id,
        profile: after.perfil || e.users?.role || "admin",
        orderId: e.loading_order_id,
        action: e.action,
        justification: e.reason,
        before: e.before_json,
        after: e.after_json,
        online: true,
        device: e.device_id || "",
      };
    }),
  });
});
function redact(order: any, role: string) {
  if (role === "guest")
    return {
      ...order,
      driver: order.driver
        ? {
            name: order.driver.name,
            document: "",
            recordedAt: order.driver.recordedAt,
            recordedBy: order.driver.recordedBy,
          }
        : undefined,
      expectedSeals: order.expectedSeals.map((s: any) => ({
        position: s.position,
        code: "",
        createdAt: s.createdAt,
        createdBy: s.createdBy,
      })),
      verifiedSeals: order.verifiedSeals.map((s: any) => ({
        position: s.position,
        code: "",
        verifiedAt: s.verifiedAt,
        verifiedBy: s.verifiedBy,
      })),
      appliedSeals: order.appliedSeals.map((s: any) => ({
        position: s.position,
        stage: s.stage,
        code: "",
        appliedAt: s.appliedAt,
        appliedBy: s.appliedBy,
      })),
      gateChecks: (order.gateChecks || []).map((g: any) => ({
        position: g.position,
        code: "",
        checkedAt: g.checkedAt,
        checkedBy: g.checkedBy,
      })),
      blockReason: order.blockReason ? "Aguardando análise do administrador" : undefined,
    };
  if (!["admin", "lideranca", "consulta"].includes(role) && order.status !== "finalizado") {
    order.expectedSeals = order.expectedSeals.map((s: any) => ({
      ...s,
      code: order.appliedSeals.some((a: any) => a.position === s.position) ? s.code : "",
    }));
  }
  return order;
}
app.get("/loading-orders", async (c) => {
  const orders = await getOrderSummaries(
    c.get("supabase"),
    c.get("actor").role === "guest" || c.req.query("active") === "true",
  );
  return c.json({
    success: true,
    data: orders.map((o) => redact(o, c.get("actor").role)),
  });
});
app.get("/loading-orders/:id", async (c) => {
  const order = await getFullOrder(c.get("supabase"), c.req.param("id"));
  if (!order) return c.json({ success: false, error: "Ordem não encontrada." }, 404);
  return c.json({ success: true, data: redact(order, c.get("actor").role) });
});
async function action(c: any, name: string, payload: any = {}) {
  const { data, error } = await c.get("supabase").rpc("tt_action", {
    p_order: c.req.param("id") || null,
    p_actor: c.get("actor").id,
    p_action: name,
    p_payload: payload,
  });
  if (error)
    return c.json(
      {
        success: false,
        error:
          error.code === "23505"
            ? "Lacre já cadastrado nesta ordem ou utilizado em outra ordem."
            : error.message,
      },
      400,
    );
  if (data?.deleted) {
    return c.json({ success: true, data });
  }
  // Return the committed state so all UI consumers update without refetching it.
  let order = null;
  try {
    order = await getFullOrder(c.get("supabase"), data.id);
  } catch {
    console.warn("Order committed; detail will be refreshed by the client.");
  }
  const result = { ...data, order: order ? redact(order, c.get("actor").role) : null };
  if (data.blocked)
    return c.json(
      {
        success: false,
        error:
          order?.blockReason ||
          "Ordem bloqueada. Solicite a revisão da liderança ou administrador.",
        data: result,
      },
      409,
    );
  return c.json({ success: true, data: result });
}
app.post("/loading-orders/:id/seal-color", async (c) =>
  action(c, "seal_color", await c.req.json()),
);
app.post("/loading-orders", async (c) => {
  const b = await c.req.json();
  const { data: masters, error: mErr } = await c
    .get("supabase")
    .from("master_data")
    .select("category,name,code")
    .eq("active", true);
  if (mErr) throw mErr;
  const list = masters || [];
  const hasDestino = list.some((m: any) => m.category === "destino" && m.name === b.destino);
  const hasTransportadora = list.some(
    (m: any) => m.category === "transportadora" && m.name === b.transportadora,
  );
  const hasTanque = list.some(
    (m: any) => m.category === "tanque" && ((m.code || m.name) === b.tanque || m.name === b.tanque),
  );
  const hasProduto = list.some(
    (m: any) =>
      m.category === "produto" &&
      ((m.code || m.name) === b.produtoCodigo || m.name === b.produtoCodigo),
  );
  if (!hasDestino || !hasTransportadora || !hasTanque || !hasProduto) {
    return c.json(
      {
        success: false,
        error:
          "Destino, Transportadora, Tanque e Produto devem estar previamente cadastrados e ativos na Base de Dados (aba Cadastros).",
      },
      400,
    );
  }
  return action(c, "create", b);
});
app.patch("/loading-orders/:id", async (c) => {
  const b = await c.req.json();
  if (b.status === "aguardando_conferencia_inicial") return action(c, "release");
  if (b.status === "aguardando_lacres_inferiores") return action(c, "checklist", b);
  if (b.status === "cancelado") return action(c, "cancel", b);
  if (b.status === "excluido" || b.action === "delete") return action(c, "delete");
  return c.json(
    { success: false, error: "Mudança de status não permitida. Use a etapa correspondente." },
    403,
  );
});
app.delete("/loading-orders/:id", (c) => action(c, "delete"));
app.post("/loading-orders/:id/unblock", async (c) => action(c, "unblock", await c.req.json()));
app.post("/loading-orders/:id/seals/register", async (c) =>
  action(c, "register", await c.req.json()),
);
app.delete("/loading-orders/:id/seals/:position", (c) =>
  action(c, "remove", { position: c.req.param("position") }),
);
app.post("/loading-orders/:id/seals/verify", async (c) => action(c, "verify", await c.req.json()));
app.post("/loading-orders/:id/seals/apply", async (c) => action(c, "apply", await c.req.json()));
app.put("/loading-orders/:id/checklist/:itemId", async (c) =>
  action(c, "answer", { ...(await c.req.json()), itemId: c.req.param("itemId") }),
);
app.post("/loading-orders/:id/leadership-release", async (c) =>
  action(c, "leadership", await c.req.json()),
);
app.post("/loading-orders/:id/hygiene", async (c) => action(c, "hygiene", await c.req.json()));
app.post("/loading-orders/:id/pause-loading", async (c) => action(c, "pause", await c.req.json()));
app.post("/loading-orders/:id/resume-loading", async (c) =>
  action(c, "resume", await c.req.json()),
);
app.post("/loading-orders/:id/start-loading", async (c) =>
  action(c, "start", await c.req.json().catch(() => ({}))),
);
app.post("/loading-orders/:id/finish-loading", async (c) =>
  action(c, "finish", await c.req.json()),
);
app.post("/loading-orders/:id/departure", async (c) => action(c, "driver", await c.req.json()));
app.post("/loading-orders/:id/gate-check", async (c) => action(c, "gate", await c.req.json()));
app.post("/loading-orders/:id/finalize", (c) => action(c, "finalize"));
export default app;
