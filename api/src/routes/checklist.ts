import { Hono } from 'hono';
import { Bindings } from '../index';

const checklist = new Hono<{ Bindings: Bindings }>();

checklist.get('/items', async (c) => {
  try {
    const { results } = await c.env.DB.prepare('SELECT * FROM checklist_items WHERE active = 1 ORDER BY sequence ASC').all();
    return c.json({ success: true, data: results });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

checklist.get('/', async (c) => {
  const orderId = c.req.param('id');
  try {
    const { results } = await c.env.DB.prepare('SELECT * FROM checklist_responses WHERE loading_order_id = ?').bind(orderId).all();
    return c.json({ success: true, data: results });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

checklist.put('/:itemId', async (c) => {
  const orderId = c.req.param('id');
  const itemId = c.req.param('itemId');
  try {
    const body = await c.req.json();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    
    await c.env.DB.prepare(`
      INSERT INTO checklist_responses (id, loading_order_id, checklist_item_id, response, observation, answered_by, answered_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(
      id, 
      orderId || null, 
      itemId || null, 
      body.response || null, 
      body.observation || null, 
      body.answered_by || null, 
      now
    ).run();
    
    return c.json({ success: true });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

checklist.post('/approve-exception', async (c) => {
  const orderId = c.req.param('id');
  try {
    const body = await c.req.json();
    
    await c.env.DB.prepare(`
      UPDATE checklist_responses 
      SET approved_by = ?, approval_reason = ? 
      WHERE id = ? AND loading_order_id = ?
    `).bind(
      body.approved_by || null, 
      body.approval_reason || null, 
      body.response_id || null, 
      orderId || null
    ).run();
    
    return c.json({ success: true });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

export default checklist;
