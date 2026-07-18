import { Hono } from 'hono';
import { cors } from 'hono/cors';
import loadingOrders from './routes/loading-orders';
import seals from './routes/seals';
import checklist from './routes/checklist';
import operations from './routes/operations';

export type Bindings = {
  DB: D1Database;
};

const app = new Hono<{ Bindings: Bindings }>();

// Configuração de CORS para permitir requisições do frontend
app.use('/*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
}));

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
