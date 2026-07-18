import { Hono } from 'hono';
import { Bindings } from '../index';

const seals = new Hono<{ Bindings: Bindings }>();

seals.get('/', async (c) => {
  const orderId = c.req.param('id');
  try {
    const { results } = await c.env.DB.prepare('SELECT * FROM seals WHERE loading_order_id = ?').bind(orderId).all();
    return c.json({ success: true, data: results });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

seals.post('/register', async (c) => {
  const orderId = c.req.param('id');
  try {
    const { position, seal_number, entry_method, status } = await c.req.json();
    
    // Verifica se o lacre já foi cadastrado no banco (RN-004 e RN-005)
    const exists = await c.env.DB.prepare('SELECT id FROM seals WHERE seal_number = ?').bind(seal_number || '').first();
    if (exists) {
      return c.json({ success: false, error: 'Este número de lacre já foi cadastrado no sistema (nesta ou em outra ordem).' }, 400);
    }

    const id = crypto.randomUUID();
    await c.env.DB.prepare(`
      INSERT INTO seals (id, loading_order_id, seal_number, position, entry_method, status, initial_checked, applied)
      VALUES (?, ?, ?, ?, ?, ?, 0, 0)
    `).bind(
      id, 
      orderId || null, 
      seal_number || null, 
      position || null, 
      entry_method || null, 
      status || 'REGISTERED'
    ).run();
    return c.json({ success: true }, 201);
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

seals.delete('/:position', async (c) => {
  const orderId = c.req.param('id');
  const position = c.req.param('position');
  try {
    await c.env.DB.prepare('DELETE FROM seals WHERE loading_order_id = ? AND position = ?').bind(orderId, position).run();
    return c.json({ success: true });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

seals.post('/verify', async (c) => {
  const orderId = c.req.param('id');
  try {
    const { seal_number, checked_by } = await c.req.json();
    const now = new Date().toISOString();
    
    const expected = await c.env.DB.prepare('SELECT * FROM seals WHERE loading_order_id = ? AND seal_number = ?').bind(orderId, seal_number).first();
    if (!expected) {
      await c.env.DB.prepare("UPDATE loading_orders SET status = 'bloqueado_divergencia' WHERE id = ?").bind(orderId).run();
      return c.json({ success: false, error: 'Lacre divergente' }, 400);
    }
    
    await c.env.DB.prepare(`
      UPDATE seals 
      SET initial_checked = 1, initial_checked_by = ?, initial_checked_at = ?, status = 'CHECKED' 
      WHERE loading_order_id = ? AND seal_number = ?
    `).bind(checked_by || null, now, orderId || null, seal_number || null).run();
    
    return c.json({ success: true });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

seals.post('/apply', async (c) => {
  const orderId = c.req.param('id');
  try {
    const { position, seal_number, applied_by } = await c.req.json();
    const now = new Date().toISOString();
    
    const expected = await c.env.DB.prepare('SELECT * FROM seals WHERE loading_order_id = ? AND position = ?').bind(orderId, position).first();
    if (!expected || expected.seal_number !== seal_number) {
      await c.env.DB.prepare("UPDATE loading_orders SET status = 'bloqueado_divergencia' WHERE id = ?").bind(orderId).run();
      return c.json({ success: false, error: 'Lacre divergente' }, 400);
    }
    
    await c.env.DB.prepare(`
      UPDATE seals 
      SET applied = 1, applied_by = ?, applied_at = ?, status = 'APPLIED' 
      WHERE loading_order_id = ? AND position = ?
    `).bind(applied_by || null, now, orderId || null, position || null).run();
    
    return c.json({ success: true });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

export default seals;
