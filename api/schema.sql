-- Schema for Tamper Trace MVP (Cloudflare D1)
-- Matches PRD section 8

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT,
  employee_number TEXT,
  email TEXT,
  role TEXT,
  active INTEGER,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS loading_orders (
  id TEXT PRIMARY KEY,
  order_number TEXT UNIQUE,
  status TEXT,
  trailer_plate TEXT,
  destination TEXT,
  carrier TEXT,
  tank_code TEXT,
  product_code TEXT,
  product_description TEXT,
  lot_number TEXT,
  planned_volume_liters REAL,
  loaded_volume_liters REAL,
  created_by TEXT,
  created_at TEXT,
  loading_started_at TEXT,
  loading_finished_at TEXT,
  finalized_at TEXT
);

CREATE TABLE IF NOT EXISTS seals (
  id TEXT PRIMARY KEY,
  loading_order_id TEXT,
  seal_number TEXT UNIQUE,
  position TEXT,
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
  id TEXT PRIMARY KEY,
  title TEXT,
  sequence INTEGER,
  active INTEGER
);

CREATE TABLE IF NOT EXISTS checklist_responses (
  id TEXT PRIMARY KEY,
  loading_order_id TEXT,
  checklist_item_id TEXT,
  response TEXT,
  observation TEXT,
  answered_by TEXT,
  answered_at TEXT,
  approved_by TEXT,
  approval_reason TEXT
);

CREATE TABLE IF NOT EXISTS leadership_releases (
  id TEXT PRIMARY KEY,
  loading_order_id TEXT,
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
  id TEXT PRIMARY KEY,
  loading_order_id TEXT,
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
  id TEXT PRIMARY KEY,
  loading_order_id TEXT,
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
