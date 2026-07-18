import { Hono } from 'hono';
import { Bindings, Variables } from '../index';

const operations = new Hono<{ Bindings: Bindings; Variables: Variables }>();

operations.post('/leadership-release', async (c) => {
  const orderId = c.req.param('id');
  try {
    const body = await c.req.json();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const supabase = c.get('supabase');
    
    const { error: insertError } = await supabase
      .from('leadership_releases')
      .insert({
        id,
        loading_order_id: orderId || null,
        leader_id: body.leader_id || null,
        trailer_confirmed: body.trailer_confirmed ?? 0,
        tank_confirmed: body.tank_confirmed ?? 0,
        product_confirmed: body.product_confirmed ?? 0,
        lot_confirmed: body.lot_confirmed ?? 0,
        line_confirmed: body.line_confirmed ?? 0,
        maneuvers_confirmed: body.maneuvers_confirmed ?? 0,
        valves_confirmed: body.valves_confirmed ?? 0,
        safe_condition_confirmed: body.safe_condition_confirmed ?? 0,
        loto_removed: body.loto_removed ?? 0,
        observation: body.observation || null,
        released_at: now
      });
      
    if (insertError) throw insertError;
    
    const { error: updateError } = await supabase
      .from('loading_orders')
      .update({ status: 'liberado_para_carregamento' })
      .eq('id', orderId);
      
    if (updateError) throw updateError;
    
    return c.json({ success: true }, 201);
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

operations.post('/start-loading', async (c) => {
  const orderId = c.req.param('id');
  try {
    const now = new Date().toISOString();
    const supabase = c.get('supabase');
    
    const { error } = await supabase
      .from('loading_orders')
      .update({
        status: 'em_carregamento',
        loading_started_at: now
      })
      .eq('id', orderId);
      
    if (error) throw error;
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
    const supabase = c.get('supabase');
    
    const { error } = await supabase
      .from('loading_orders')
      .update({
        status: 'aguardando_lacres_superiores',
        loading_finished_at: now,
        loaded_volume_liters: loaded_volume_liters || null
      })
      .eq('id', orderId);
      
    if (error) throw error;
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
    const supabase = c.get('supabase');
    
    const { error } = await supabase
      .from('departures')
      .insert({
        id,
        loading_order_id: orderId || null,
        driver_name: body.driver_name || null,
        document_type: body.document_type || null,
        document_number: body.document_number || null,
        departure_date: body.departure_date || null,
        departure_time: body.departure_time || null,
        created_at: now
      });
      
    if (error) throw error;
    return c.json({ success: true }, 201);
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

operations.post('/finalize', async (c) => {
  const orderId = c.req.param('id');
  try {
    const now = new Date().toISOString();
    const supabase = c.get('supabase');
    
    const { error } = await supabase
      .from('loading_orders')
      .update({
        status: 'finalizado',
        finalized_at: now
      })
      .eq('id', orderId);
      
    if (error) throw error;
    return c.json({ success: true });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

export default operations;
