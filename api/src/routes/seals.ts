import { Hono } from 'hono';
import { Bindings, Variables } from '../index';

const seals = new Hono<{ Bindings: Bindings; Variables: Variables }>();

seals.get('/', async (c) => {
  const orderId = c.req.param('id');
  try {
    const supabase = c.get('supabase');
    const { data, error } = await supabase
      .from('seals')
      .select('*')
      .eq('loading_order_id', orderId);

    if (error) throw error;
    return c.json({ success: true, data });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

seals.post('/register', async (c) => {
  const orderId = c.req.param('id');
  try {
    const { position, seal_number, entry_method, status } = await c.req.json();
    const supabase = c.get('supabase');
    
    // Verifica se o lacre já foi cadastrado no banco (RN-004 e RN-005)
    const { data: exists, error: existsError } = await supabase
      .from('seals')
      .select('id')
      .eq('seal_number', seal_number || '')
      .maybeSingle();
      
    if (exists) {
      return c.json({ success: false, error: 'Este número de lacre já foi cadastrado no sistema (nesta ou em outra ordem).' }, 400);
    }

    const id = crypto.randomUUID();
    const { error: insertError } = await supabase
      .from('seals')
      .insert({
        id,
        loading_order_id: orderId || null,
        seal_number: seal_number || null,
        position: position || null,
        entry_method: entry_method || null,
        status: status || 'REGISTERED',
        initial_checked: 0,
        applied: 0
      });

    if (insertError) throw insertError;
    return c.json({ success: true }, 201);
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

seals.delete('/:position', async (c) => {
  const orderId = c.req.param('id');
  const position = c.req.param('position');
  try {
    const supabase = c.get('supabase');
    const { error } = await supabase
      .from('seals')
      .delete()
      .eq('loading_order_id', orderId)
      .eq('position', position);

    if (error) throw error;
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
    const supabase = c.get('supabase');
    
    const { data: expected, error: expectedError } = await supabase
      .from('seals')
      .select('*')
      .eq('loading_order_id', orderId)
      .eq('seal_number', seal_number)
      .maybeSingle();
      
    if (!expected) {
      await supabase
        .from('loading_orders')
        .update({ status: 'bloqueado_divergencia' })
        .eq('id', orderId);
      return c.json({ success: false, error: 'Lacre divergente' }, 400);
    }
    
    const { error: updateError } = await supabase
      .from('seals')
      .update({
        initial_checked: 1,
        initial_checked_by: checked_by || null,
        initial_checked_at: now,
        status: 'CHECKED'
      })
      .eq('loading_order_id', orderId)
      .eq('seal_number', seal_number);

    if (updateError) throw updateError;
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
    const supabase = c.get('supabase');
    
    const { data: expected, error: expectedError } = await supabase
      .from('seals')
      .select('*')
      .eq('loading_order_id', orderId)
      .eq('position', position)
      .maybeSingle();
      
    if (!expected || expected.seal_number !== seal_number) {
      await supabase
        .from('loading_orders')
        .update({ status: 'bloqueado_divergencia' })
        .eq('id', orderId);
      return c.json({ success: false, error: 'Lacre divergente' }, 400);
    }
    
    const { error: updateError } = await supabase
      .from('seals')
      .update({
        applied: 1,
        applied_by: applied_by || null,
        applied_at: now,
        status: 'APPLIED'
      })
      .eq('loading_order_id', orderId)
      .eq('position', position);

    if (updateError) throw updateError;
    return c.json({ success: true });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

export default seals;
