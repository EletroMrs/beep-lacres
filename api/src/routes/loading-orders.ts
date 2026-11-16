const DETAIL_SELECT =
  "*, seals(*), checklist_responses(*), leadership_releases(*), departures(driver_name,document_number,departure_date,departure_time,created_at,recorded_by,recorded_at), gate_checks(*), loading_events(*)";
// The overview and CSV need counts and order fields, never signature images or full history.
const SUMMARY_SELECT =
  "*, seals(position,initial_checked,initial_checked_by,initial_checked_at,applied,applied_by,applied_at,application_stage,created_by,created_at), checklist_responses(checklist_item_id,response,answered_by,answered_at,approved_by,approval_reason), leadership_releases(leader_id,released_at), departures(driver_name,recorded_by,recorded_at), gate_checks(position,checked_by,checked_at), loading_events(sequence,event_type,user_name,user_profile,occurred_at)";

export async function getFullOrder(supabase: any, id: string): Promise<any> {
  const { data, error } = await supabase
    .from("loading_orders")
    .select(DETAIL_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? mapOrder(data) : null;
}

export async function getOrderSummaries(supabase: any, activeOnly = false): Promise<any[]> {
  const rows: any[] = [];
  for (let offset = 0; ; offset += 500) {
    let query = supabase
      .from("loading_orders")
      .select(SUMMARY_SELECT)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + 499);
    if (activeOnly) query = query.not("status", "in", "(finalizado,cancelado)");
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...data);
    if (data.length < 500) break;
  }
  return rows.map(mapOrder);
}

function formatBlockReason(reason?: string | null): string | undefined {
  if (!reason) return undefined;
  return String(reason)
    .replace(/\bna etapa verify\b/gi, "na etapa de Conferência inicial")
    .replace(/\bna etapa apply\b/gi, "na etapa de Aplicação dos lacres")
    .replace(/\bna etapa gate\b/gi, "na etapa de Conferência da portaria")
    .replace(/\bna etapa checklist\b/gi, "na etapa de Checklist da carreta")
    .replace(/\bna etapa leadership\b/gi, "na etapa de Liberação da liderança")
    .replace(/\bna etapa register\b/gi, "na etapa de Cadastro dos lacres");
}

function mapOrder(orderRow: any) {
  const seals = orderRow.seals || [];
  const checklistRows = orderRow.checklist_responses || [];
  const releaseRow = Array.isArray(orderRow.leadership_releases)
    ? orderRow.leadership_releases[0]
    : orderRow.leadership_releases;
  const departureRow = Array.isArray(orderRow.departures)
    ? orderRow.departures[0]
    : orderRow.departures;
  const gateChecks = orderRow.gate_checks || [];
  const expectedSeals = seals.map((s: any) => ({
    position: s.position,
    code: s.seal_number || "",
    createdAt: s.created_at || orderRow.created_at,
    createdBy: s.created_by || orderRow.created_by,
    manual: s.entry_method === "MANUAL",
    justification: s.justification,
  }));

  const verifiedSeals = seals
    .filter((s: any) => s.initial_checked === 1 || s.initial_checked === true)
    .map((s: any) => ({
      code: s.seal_number || "",
      position: s.position,
      verifiedAt: s.initial_checked_at,
      verifiedBy: s.initial_checked_by,
    }));

  const appliedSeals = seals
    .filter((s: any) => s.applied === 1 || s.applied === true)
    .map((s: any) => ({
      position: s.position,
      code: s.seal_number || "",
      stage: s.application_stage,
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
    exceptionReason: r.approval_reason || undefined,
  }));

  return {
    id: orderRow.id,
    updatedAt: orderRow.updated_at,
    statusChangedAt: orderRow.status_changed_at,
    finalizedAt: orderRow.finalized_at,
    finalizedBy: orderRow.finalized_by,
    sealColor: orderRow.seal_color_id
      ? { id: orderRow.seal_color_id, name: orderRow.seal_color_name, hex: orderRow.seal_color_hex }
      : undefined,
    data: orderRow.order_date || orderRow.created_at?.slice(0, 10),
    observacoes: orderRow.observations,
    blockReason: formatBlockReason(orderRow.block_reason),
    blockType: orderRow.block_type,
    blockedFrom: orderRow.blocked_from,
    gateChecks: (gateChecks || []).map((g: any) => ({
      position: g.position,
      code: g.seal_number,
      checkedBy: g.checked_by,
      checkedAt: g.checked_at,
    })),
    gateFinishedAt: orderRow.gate_finished_at,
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
      ...orderRow.checklist_extra,
      responses: checklistResponses,
      approvedAt: orderRow.checklist_approved_at || undefined,
      approvedBy: orderRow.checklist_approved_by || undefined,
    },
    loading: {
      events: (orderRow.loading_events || [])
        .sort((a: any, b: any) => Number(a.sequence) - Number(b.sequence))
        .map((e: any) => ({
          id: e.id,
          sequence: Number(e.sequence),
          type: e.event_type,
          user: e.user_name,
          profile: e.user_profile,
          at: e.occurred_at,
          reason: e.reason,
          observation: e.observation,
          volumeLoaded: e.details?.volumeLoaded,
          occurrences: e.details?.occurrences,
        })),
      occurrences: orderRow.loading_occurrences,
      observation: orderRow.loading_observation,
      startedAt: orderRow.loading_started_at || undefined,
      finishedAt: orderRow.loading_finished_at || undefined,
      startedBy: orderRow.loading_started_by,
      finishedBy: orderRow.loading_finished_by,
      volumeLoaded: orderRow.loaded_volume_liters || undefined,
    },
    driver: departureRow
      ? {
          name: departureRow.driver_name,
          document: departureRow.document_number,
          exitDate: departureRow.departure_date,
          exitTime: departureRow.departure_time,
          docsReceived: true,
          recordedAt: departureRow.recorded_at || departureRow.created_at,
          recordedBy: departureRow.recorded_by,
        }
      : undefined,
    release: releaseRow
      ? {
          leaderName: releaseRow.leader_id,
          pin: "",
          leaderRE: "",
          carretaCorreta:
            releaseRow.trailer_confirmed === 1 || releaseRow.trailer_confirmed === true,
          tanqueCorreto: releaseRow.tank_confirmed === 1 || releaseRow.tank_confirmed === true,
          produtoCorreto:
            releaseRow.product_confirmed === 1 || releaseRow.product_confirmed === true,
          loteCorreto: releaseRow.lot_confirmed === 1 || releaseRow.lot_confirmed === true,
          linhaConectada: releaseRow.line_confirmed === 1 || releaseRow.line_confirmed === true,
          manobrasOK:
            releaseRow.maneuvers_confirmed === 1 || releaseRow.maneuvers_confirmed === true,
          valvulasOK: releaseRow.valves_confirmed === 1 || releaseRow.valves_confirmed === true,
          condicaoSegura:
            releaseRow.safe_condition_confirmed === 1 ||
            releaseRow.safe_condition_confirmed === true,
          lotoRemovido: releaseRow.loto_removed === 1 || releaseRow.loto_removed === true,
          releasedAt: releaseRow.released_at,
          observation: releaseRow.observation || "",
        }
      : undefined,
  };
}
