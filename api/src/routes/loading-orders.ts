import { Hono } from 'hono';
import { Bindings, Variables } from '../index';

const loadingOrders = new Hono<{ Bindings: Bindings; Variables: Variables }>();

async function getFullOrder(supabase: any, id: string): Promise<any> {
  const { data: orderRow, error: orderError } = await supabase
    .from('loading_orders')
    .select('*')
    .eq('id', id)
    .single();
    
  if (orderError || !orderRow) return null;

  const { data: sealsRows, error: sealsError } = await supabase
    .from('seals')
    .select('*')
    .eq('loading_order_id', id);
    
  const { data: checklistRows, error: checklistError } = await supabase
    .from('checklist_responses')
    .select('*')
    .eq('loading_order_id', id);
    
  const { data: releaseRow, error: releaseError } = await supabase
    .from('leadership_releases')
    .select('*')
    .eq('loading_order_id', id)
    .maybeSingle();
    
  const { data: departureRow, error: departureError } = await supabase
    .from('departures')
    .select('*')
    .eq('loading_order_id', id)
    .maybeSingle();

  const seals = sealsRows || [];
  const expectedSeals = seals.map((s: any) => ({
    position: s.position,
    code: s.seal_number,
    createdAt: s.initial_checked_at || orderRow.created_at,
    createdBy: s.initial_checked_by || orderRow.created_by,
    manual: s.entry_method === 'MANUAL',
  }));

  const verifiedSeals = seals
    .filter((s: any) => s.initial_checked === 1 || s.initial_checked === true)
    .map((s: any) => ({
      code: s.seal_number,
      verifiedAt: s.initial_checked_at,
      verifiedBy: s.initial_checked_by,
    }));

  const appliedSeals = seals
    .filter((s: any) => s.applied === 1 || s.applied === true)
    .map((s: any) => ({
      position: s.position,
      code: s.seal_number,
      appliedAt: s.applied_at,
      appliedBy: s.applied_by,
    }));

  const checklistResponses = (checklistRows || []).map((r: any) => ({
    itemId: r.checklist_item_id,
    answer: r.response,
    observation: r.observation || undefined,
    answeredAt: r.answered_at,
    answeredBy: r.answered_by,
    exceptionApprovedAt: r.approved_by ? r.answered_at : undefined,
    exceptionApprovedBy: r.approved_by || undefined,
  }));

  return {
    id: orderRow.id,
    code: orderRow.order_number,
    status: orderRow.status,
    placa: orderRow.trailer_plate,
    destino: orderRow.destination,
    transportadora: orderRow.carrier,
    tanque: orderRow.tank_code,
    produtoCodigo: orderRow.product_code,
    produtoDescricao: orderRow.product_description,
    lote: orderRow.lot_number,
    volumeProgramado: orderRow.planned_volume_liters,
    createdAt: orderRow.created_at,
    createdBy: orderRow.created_by,
    expectedSeals,
    verifiedSeals,
    appliedSeals,
    checklist: {
      responses: checklistResponses,
      approvedAt: orderRow.loading_started_at || undefined,
      approvedBy: releaseRow ? (releaseRow.leader_id as string) : undefined,
    },
    loading: {
      startedAt: orderRow.loading_started_at || undefined,
      finishedAt: orderRow.loading_finished_at || undefined,
      startedBy: orderRow.created_by,
      finishedBy: orderRow.created_by,
      volumeLoaded: orderRow.loaded_volume_liters || undefined,
    },
    driver: departureRow ? {
      name: departureRow.driver_name,
      document: departureRow.document_number,
      exitDate: departureRow.departure_date,
      exitTime: departureRow.departure_time,
      docsReceived: true,
      driverSignature: departureRow.driver_signature_key || '',
      operatorSignature: departureRow.operator_signature_key || '',
      finalizedAt: departureRow.created_at,
      finalizedBy: orderRow.created_by,
    } : undefined,
    release: releaseRow ? {
      leaderName: releaseRow.leader_id,
      pin: '1234',
      carretaCorreta: releaseRow.trailer_confirmed === 1 || releaseRow.trailer_confirmed === true,
      tanqueCorreto: releaseRow.tank_confirmed === 1 || releaseRow.tank_confirmed === true,
      produtoCorreto: releaseRow.product_confirmed === 1 || releaseRow.product_confirmed === true,
      loteCorreto: releaseRow.lot_confirmed === 1 || releaseRow.lot_confirmed === true,
      linhaConectada: releaseRow.line_confirmed === 1 || releaseRow.line_confirmed === true,
      manobrasOK: releaseRow.maneuvers_confirmed === 1 || releaseRow.maneuvers_confirmed === true,
      valvulasOK: releaseRow.valves_confirmed === 1 || releaseRow.valves_confirmed === true,
      condicaoSegura: releaseRow.safe_condition_confirmed === 1 || releaseRow.safe_condition_confirmed === true,
      lotoRemovido: releaseRow.loto_removed === 1 || releaseRow.loto_removed === true,
      releasedAt: releaseRow.released_at,
      observation: releaseRow.observation || '',
    } : undefined,
  };
}

// GET /api/v1/loading-orders
loadingOrders.get('/', async (c) => {
  try {
    const supabase = c.get('supabase');
    const { data: results, error } = await supabase
      .from('loading_orders')
      .select('id')
      .order('created_at', { ascending: false });
      
    if (error) throw error;
    
    const orders = await Promise.all(
      (results || []).map((row: any) => getFullOrder(supabase, row.id))
    );
    
    return c.json({ success: true, data: orders.filter(Boolean) });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// POST /api/v1/loading-orders
loadingOrders.post('/', async (c) => {
  try {
    const body = await c.req.json();
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const supabase = c.get('supabase');
    
    const { error } = await supabase
      .from('loading_orders')
      .insert({
        id,
        order_number: body.order_number || null,
        status: 'aguardando_cadastro_lacres',
        trailer_plate: body.trailer_plate || body.placa || null,
        destination: body.destination || body.destino || null,
        carrier: body.carrier || body.transportadora || null,
        tank_code: body.tank_code || body.tanque || null,
        product_code: body.product_code || body.produtoCodigo || null,
        product_description: body.product_description || body.produtoDescricao || null,
        lot_number: body.lot_number || body.lote || null,
        planned_volume_liters: body.planned_volume_liters || body.volumeProgramado || null,
        created_by: body.created_by || null,
        created_at: createdAt
      });

    if (error) throw error;
    return c.json({ success: true, id }, 201);
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// GET /api/v1/loading-orders/:id
loadingOrders.get('/:id', async (c) => {
  const id = c.req.param('id');
  try {
    const supabase = c.get('supabase');
    const order = await getFullOrder(supabase, id);
    if (!order) return c.json({ success: false, error: 'Order not found' }, 404);
    return c.json({ success: true, data: order });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// PATCH /api/v1/loading-orders/:id
loadingOrders.patch('/:id', async (c) => {
  const id = c.req.param('id');
  try {
    const body = await c.req.json();
    const supabase = c.get('supabase');
    
    if (body.status) {
      const { error } = await supabase
        .from('loading_orders')
        .update({ status: body.status })
        .eq('id', id);
      if (error) throw error;
    }
    
    return c.json({ success: true });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

export default loadingOrders;
