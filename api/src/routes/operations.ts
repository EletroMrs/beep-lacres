import { Hono } from 'hono';
import { Bindings } from '../index';

const operations = new Hono<{ Bindings: Bindings }>();

operations.post('/leadership-release', async (c) => {
  const orderId = c.req.param('id');
  try {
    const body = await c.req.json();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    
    const insert = c.env.DB.prepare(`
      INSERT INTO leadership_releases (
        id, loading_order_id, leader_id, trailer_confirmed, tank_confirmed, product_confirmed, 
        lot_confirmed, line_confirmed, maneuvers_confirmed, valves_confirmed, safe_condition_confirmed, 
        loto_removed, observation, released_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      id, 
      orderId || null, 
      body.leader_id || null, 
      body.trailer_confirmed ?? 0, 
      body.tank_confirmed ?? 0, 
      body.product_confirmed ?? 0,
      body.lot_confirmed ?? 0, 
      body.line_confirmed ?? 0, 
      body.maneuvers_confirmed ?? 0, 
      body.valves_confirmed ?? 0, 
      body.safe_condition_confirmed ?? 0, 
      body.loto_removed ?? 0, 
      body.observation || null, 
      now
    );
    
    const updateOrder = c.env.DB.prepare(`UPDATE loading_orders SET status = 'liberado_para_carregamento' WHERE id = ?`).bind(orderId);
    
    await c.env.DB.batch([insert, updateOrder]);
    return c.json({ success: true }, 201);
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

operations.post('/start-loading', async (c) => {
  const orderId = c.req.param('id');
  try {
    const now = new Date().toISOString();
    await c.env.DB.prepare(`UPDATE loading_orders SET status = 'em_carregamento', loading_started_at = ? WHERE id = ?`).bind(now, orderId).run();
    return c.json({ success: true });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

operations.post('/finish-loading', async (c) => {
  const orderId = c.req.param('id');
  try {
    const { loaded_volume_liters } = await c.req.json();
    const now = new Date().toISOString();
    await c.env.DB.prepare(`
      UPDATE loading_orders 
      SET status = 'aguardando_lacres_superiores', loading_finished_at = ?, loaded_volume_liters = ? 
      WHERE id = ?
    `).bind(now, loaded_volume_liters || null, orderId).run();
    return c.json({ success: true });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

operations.post('/departure', async (c) => {
  const orderId = c.req.param('id');
  try {
    const body = await c.req.json();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    
    await c.env.DB.prepare(`
      INSERT INTO departures (id, loading_order_id, driver_name, document_type, document_number, departure_date, departure_time, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      id, 
      orderId || null, 
      body.driver_name || null, 
      body.document_type || null, 
      body.document_number || null, 
      body.departure_date || null, 
      body.departure_time || null, 
      now
    ).run();
    
    return c.json({ success: true }, 201);
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

operations.post('/finalize', async (c) => {
  const orderId = c.req.param('id');
  try {
    const now = new Date().toISOString();
    await c.env.DB.prepare(`UPDATE loading_orders SET status = 'finalizado', finalized_at = ? WHERE id = ?`).bind(now, orderId).run();
    return c.json({ success: true });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

export default operations;
