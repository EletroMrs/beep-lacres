-- Supabase Postgres. Integer flags preserve the existing API contract.
BEGIN;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name TEXT,
  employee_number TEXT,
  email TEXT,
  role TEXT,
  active INTEGER,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS loading_orders (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  order_number TEXT UNIQUE,
  status TEXT,
  trailer_plate TEXT,
  destination TEXT,
  carrier TEXT,
  tank_code TEXT,
  product_code TEXT,
  product_description TEXT,
  lot_number TEXT,
  planned_volume_liters NUMERIC CHECK (planned_volume_liters >= 0),
  loaded_volume_liters NUMERIC CHECK (loaded_volume_liters >= 0),
  created_by TEXT,
  created_at TEXT,
  loading_started_at TEXT,
  loading_finished_at TEXT,
  finalized_at TEXT
);

CREATE TABLE IF NOT EXISTS seals (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  loading_order_id TEXT NOT NULL REFERENCES public.loading_orders(id) ON DELETE CASCADE,
  seal_number TEXT NOT NULL UNIQUE,
  position TEXT NOT NULL CHECK (position IN ('SAIDA_1','SAIDA_2','SAIDA_3','SAIDA_4','BOCA_1','BOCA_2','BOCA_3')),
  initial_checked INTEGER,
  initial_checked_by TEXT,
  initial_checked_at TEXT,
  applied INTEGER,
  applied_by TEXT,
  applied_at TEXT,
  entry_method TEXT,
  status TEXT
);

CREATE TABLE IF NOT EXISTS checklist_items (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  title TEXT,
  sequence INTEGER,
  active INTEGER
);

CREATE TABLE IF NOT EXISTS checklist_responses (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  loading_order_id TEXT NOT NULL REFERENCES public.loading_orders(id) ON DELETE CASCADE,
  checklist_item_id TEXT NOT NULL REFERENCES public.checklist_items(id),
  response TEXT,
  observation TEXT,
  answered_by TEXT,
  answered_at TEXT,
  approved_by TEXT,
  approval_reason TEXT
);

CREATE TABLE IF NOT EXISTS leadership_releases (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  loading_order_id TEXT NOT NULL REFERENCES public.loading_orders(id) ON DELETE CASCADE,
  leader_id TEXT,
  trailer_confirmed INTEGER,
  tank_confirmed INTEGER,
  product_confirmed INTEGER,
  lot_confirmed INTEGER,
  line_confirmed INTEGER,
  maneuvers_confirmed INTEGER,
  valves_confirmed INTEGER,
  safe_condition_confirmed INTEGER,
  loto_removed INTEGER,
  observation TEXT,
  released_at TEXT
);

CREATE TABLE IF NOT EXISTS departures (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  loading_order_id TEXT NOT NULL REFERENCES public.loading_orders(id) ON DELETE CASCADE,
  driver_name TEXT,
  document_type TEXT,
  document_number TEXT,
  departure_date TEXT,
  departure_time TEXT,
  driver_signature_key TEXT,
  operator_signature_key TEXT,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  loading_order_id TEXT NOT NULL REFERENCES public.loading_orders(id) ON DELETE CASCADE,
  entity_type TEXT,
  entity_id TEXT,
  action TEXT,
  user_id TEXT,
  before_json TEXT,
  after_json TEXT,
  reason TEXT,
  device_id TEXT,
  offline_created INTEGER,
  created_at TEXT
);

ALTER TABLE public.seals ADD CONSTRAINT seals_order_position_key UNIQUE (loading_order_id, position);
ALTER TABLE public.checklist_responses ADD CONSTRAINT checklist_order_item_key UNIQUE (loading_order_id, checklist_item_id);
ALTER TABLE public.leadership_releases ADD CONSTRAINT release_order_key UNIQUE (loading_order_id);
ALTER TABLE public.departures ADD CONSTRAINT departure_order_key UNIQUE (loading_order_id);
CREATE INDEX loading_orders_created_at_idx ON public.loading_orders (created_at DESC);
CREATE INDEX loading_orders_status_idx ON public.loading_orders (status);
CREATE INDEX checklist_responses_item_idx ON public.checklist_responses (checklist_item_id);
CREATE INDEX audit_logs_order_idx ON public.audit_logs (loading_order_id);
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.users FROM anon, authenticated;
GRANT ALL ON TABLE public.users TO service_role;
ALTER TABLE public.loading_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.loading_orders FROM anon, authenticated;
GRANT ALL ON TABLE public.loading_orders TO service_role;
ALTER TABLE public.seals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.seals FROM anon, authenticated;
GRANT ALL ON TABLE public.seals TO service_role;
ALTER TABLE public.checklist_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.checklist_items FROM anon, authenticated;
GRANT ALL ON TABLE public.checklist_items TO service_role;
ALTER TABLE public.checklist_responses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.checklist_responses FROM anon, authenticated;
GRANT ALL ON TABLE public.checklist_responses TO service_role;
ALTER TABLE public.leadership_releases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.leadership_releases FROM anon, authenticated;
GRANT ALL ON TABLE public.leadership_releases TO service_role;
ALTER TABLE public.departures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.departures FROM anon, authenticated;
GRANT ALL ON TABLE public.departures TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.audit_logs FROM anon, authenticated;
GRANT ALL ON TABLE public.audit_logs TO service_role;
INSERT INTO public.checklist_items (id, title, sequence, active) VALUES
('1', 'Verificação da placa de inspeção', 1, 1),
('2', 'A carreta possui corta-chamas', 2, 1),
('3', 'A carreta está aterrada', 3, 1),
('4', 'A válvula do dique de contenção está fechada', 4, 1),
('5', 'Não existem anormalidades externas', 5, 1),
('6', 'A carreta está com os calços instalados', 6, 1),
('7', 'O interior do tanque foi verificado', 7, 1),
('8', 'O tanque está vazio ou devidamente esgotado', 8, 1),
('9', 'O piso está em boas condições e nivelado', 9, 1),
('10', 'O certificado de higienização está válido', 10, 1),
('11', 'Os registros de saída estão fechados', 11, 1),
('12', 'A carreta está em condições de ser carregada', 12, 1)
ON CONFLICT (id) DO NOTHING;
COMMIT;
