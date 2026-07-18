import { Hono } from 'hono';
import { Bindings, Variables } from '../index';

const checklist = new Hono<{ Bindings: Bindings; Variables: Variables }>();

checklist.get('/items', async (c) => {
  try {
    const supabase = c.get('supabase');
    const { data, error } = await supabase
      .from('checklist_items')
      .select('*')
      .eq('active', 1)
      .order('sequence', { ascending: true });

    if (error) throw error;
    return c.json({ success: true, data });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

checklist.get('/', async (c) => {
  const orderId = c.req.param('id');
  try {
    const supabase = c.get('supabase');
    const { data, error } = await supabase
      .from('checklist_responses')
      .select('*')
      .eq('loading_order_id', orderId);

    if (error) throw error;
    return c.json({ success: true, data });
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
    const supabase = c.get('supabase');
    
    const { error } = await supabase
      .from('checklist_responses')
      .insert({
        id,
        loading_order_id: orderId || null,
        checklist_item_id: itemId || null,
        response: body.response || null,
        observation: body.observation || null,
        answered_by: body.answered_by || null,
        answered_at: now
      });

    if (error) throw error;
    return c.json({ success: true });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

checklist.post('/approve-exception', async (c) => {
  const orderId = c.req.param('id');
  try {
    const body = await c.req.json();
    const supabase = c.get('supabase');
    
    const { error } = await supabase
      .from('checklist_responses')
      .update({
        approved_by: body.approved_by || null,
        approval_reason: body.approval_reason || null
      })
      .eq('id', body.response_id || null)
      .eq('loading_order_id', orderId || null);

    if (error) throw error;
    return c.json({ success: true });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

export default checklist;
