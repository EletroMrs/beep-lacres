import { Hono } from "hono";
import { cors } from "hono/cors";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import workflow from "./workflow";

export type Bindings = {
  MASTER_PASSWORD: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
};

export type Variables = {
  supabase: SupabaseClient;
  actor: { id: string; name: string; username: string; role: string };
};

const app = new Hono<{ Bindings: Bindings; Variables: Variables }>();

// Configuração de CORS para permitir requisições do frontend
app.use(
  "/*",
  cors({
    origin: [
      "http://localhost:8080",
      "http://localhost:8081",
      "http://127.0.0.1:8080",
      "http://127.0.0.1:8081",
    ],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  }),
);

// Injetar o cliente Supabase no contexto
app.use("/*", async (c, next) => {
  if (!c.env.SUPABASE_URL || !c.env.SUPABASE_SERVICE_ROLE_KEY) {
    return c.json({ success: false, error: "Configuração do Supabase ausente no backend." }, 503);
  }
  const supabase = createClient(c.env.SUPABASE_URL, c.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
    },
  });
  c.set("supabase", supabase);
  await next();
});

// Rota base
app.get("/", (c) => {
  return c.json({ message: "Tamper Trace API — Supabase" });
});

app.route("/api/v1", workflow);
app.onError((error, c) =>
  c.json({ success: false, error: error.message || "Erro ao processar solicitação." }, 500),
);

export default app;
