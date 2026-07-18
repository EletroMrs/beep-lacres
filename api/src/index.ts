import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import loadingOrders from './routes/loading-orders';
import seals from './routes/seals';
import checklist from './routes/checklist';
import operations from './routes/operations';

export type Bindings = {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
};

export type Variables = {
  supabase: SupabaseClient;
};

const app = new Hono<{ Bindings: Bindings; Variables: Variables }>();

// Configuração de CORS para permitir requisições do frontend
app.use('/*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
}));

// Injetar o cliente Supabase no contexto
app.use('/*', async (c, next) => {
  const supabase = createClient(c.env.SUPABASE_URL, c.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
    },
  });
  c.set('supabase', supabase);
  await next();
});

// Rota base
app.get('/', (c) => {
  return c.json({ message: 'Tamper Trace API (Fase 2) is running!' });
});

// Registrar rotas
app.route('/api/v1/loading-orders', loadingOrders);
app.route('/api/v1/loading-orders/:id/seals', seals);
app.route('/api/v1/loading-orders/:id/checklist', checklist);
app.route('/api/v1/loading-orders/:id', operations);

export default app;
