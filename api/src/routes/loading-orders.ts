import { Hono } from 'hono';
import { Bindings } from '../index';

const loadingOrders = new Hono<{ Bindings: Bindings }>();

async function getFullOrder(db: any, id: string): Promise<any> {
  const orderRow = await db.prepare('SELECT * FROM loading_orders WHERE id = ?').bind(id).first();
  if (!orderRow) return null;

  const sealsRows = await db.prepare('SELECT * FROM seals WHERE loading_order_id = ?').bind(id).all();
  const checklistRows = await db.prepare('SELECT * FROM checklist_responses WHERE loading_order_id = ?').bind(id).all();
  const releaseRow = await db.prepare('SELECT * FROM leadership_releases WHERE loading_order_id = ?').bind(id).first();
  const departureRow = await db.prepare('SELECT * FROM departures WHERE loading_order_id = ?').bind(id).first();

  const seals = sealsRows.results || [];
  const expectedSeals = seals.map((s: any) => ({
    position: s.position,
    code: s.seal_number,
    createdAt: s.initial_checked_at || orderRow.created_at,
    createdBy: s.initial_checked_by || orderRow.created_by,
    manual: s.entry_method === 'MANUAL',
  }));

  const verifiedSeals = seals
    .filter((s: any) => s.initial_checked === 1)
    .map((s: any) => ({
      code: s.seal_number,
      verifiedAt: s.initial_checked_at,
      verifiedBy: s.initial_checked_by,
    }));

  const appliedSeals = seals
    .filter((s: any) => s.applied === 1)
    .map((s: any) => ({
      position: s.position,
      code: s.seal_number,
      appliedAt: s.applied_at,
      appliedBy: s.applied_by,
    }));

  const checklistResponses = (checklistRows.results || []).map((r: any) => ({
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
      carretaCorreta: releaseRow.trailer_confirmed === 1,
      tanqueCorreto: releaseRow.tank_confirmed === 1,
      produtoCorreto: releaseRow.product_confirmed === 1,
      loteCorreto: releaseRow.lot_confirmed === 1,
      linhaConectada: releaseRow.line_confirmed === 1,
      manobrasOK: releaseRow.maneuvers_confirmed === 1,
      valvulasOK: releaseRow.valves_confirmed === 1,
      condicaoSegura: releaseRow.safe_condition_confirmed === 1,
      lotoRemovido: releaseRow.loto_removed === 1,
      releasedAt: releaseRow.released_at,
      observation: releaseRow.observation || '',
    } : undefined,
  };
}

// GET /api/v1/loading-orders
loadingOrders.get('/', async (c) => {
  try {
    const { results } = await c.env.DB.prepare(
      'SELECT id FROM loading_orders ORDER BY created_at DESC'
    ).all();
    
    const orders = await Promise.all(
      (results || []).map((row: any) => getFullOrder(c.env.DB, row.id))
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
    
    const stmt = c.env.DB.prepare(`
      INSERT INTO loading_orders (
        id, order_number, status, trailer_plate, destination, 
        carrier, tank_code, product_code, product_description, 
        lot_number, planned_volume_liters, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      id,
      body.order_number || null,
      'aguardando_cadastro_lacres',
      body.trailer_plate || body.placa || null,
      body.destination || body.destino || null,
      body.carrier || body.transportadora || null,
      body.tank_code || body.tanque || null,
      body.product_code || body.produtoCodigo || null,
      body.product_description || body.produtoDescricao || null,
      body.lot_number || body.lote || null,
      body.planned_volume_liters || body.volumeProgramado || null,
      body.created_by || null,
      createdAt
    );

    await stmt.run();
    return c.json({ success: true, id }, 201);
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// GET /api/v1/loading-orders/:id
loadingOrders.get('/:id', async (c) => {
  const id = c.req.param('id');
  try {
    const order = await getFullOrder(c.env.DB, id);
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
    if (body.status) {
      await c.env.DB.prepare('UPDATE loading_orders SET status = ? WHERE id = ?').bind(body.status, id).run();
    }
    return c.json({ success: true });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

export default loadingOrders;
