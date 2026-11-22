// Esquema do banco (SQLite dentro do Durable Object).
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('pro','space','admin')),
  name TEXT NOT NULL,
  phone TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS professionals (
  user_id INTEGER PRIMARY KEY,
  profession TEXT NOT NULL,
  specialties TEXT NOT NULL DEFAULT '[]',
  council TEXT,
  reg_number TEXT,
  reg_uf TEXT,
  bio TEXT,
  education TEXT,
  experience TEXT,
  procedures TEXT,
  lat REAL,
  lng REAL,
  city_label TEXT,
  radius_km REAL NOT NULL DEFAULT 15,
  min_rate REAL NOT NULL DEFAULT 0,
  available_days TEXT NOT NULL DEFAULT '[]',
  available_shifts TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS spaces (
  user_id INTEGER PRIMARY KEY,
  space_type TEXT NOT NULL,
  description TEXT,
  address TEXT,
  lat REAL,
  lng REAL,
  city_label TEXT,
  structure TEXT NOT NULL DEFAULT '[]',
  specialties_offered TEXT NOT NULL DEFAULT '[]',
  specialties_sought TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS space_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  space_id INTEGER NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_space_photos_space ON space_photos (space_id);

CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  space_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('plantao','sala')),
  title TEXT NOT NULL,
  profession TEXT,
  specialty TEXT,
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  patients INTEGER,
  price REAL NOT NULL,
  urgent INTEGER NOT NULL DEFAULT 0,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta','preenchida','cancelada')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS likes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id INTEGER NOT NULL,
  pro_id INTEGER NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('pro','space')),
  value TEXT NOT NULL CHECK (value IN ('like','pass')),
  counter_offer REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (listing_id, pro_id, side)
);

CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id INTEGER NOT NULL,
  pro_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'match' CHECK (status IN ('match','confirmado','concluido','cancelado')),
  agreed_price REAL NOT NULL,
  fee_pct REAL NOT NULL,
  via_urgent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  confirmed_at TEXT,
  UNIQUE (listing_id, pro_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER NOT NULL,
  sender_id INTEGER NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ratings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER NOT NULL,
  from_user INTEGER NOT NULL,
  to_user INTEGER NOT NULL,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (match_id, from_user)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS favorites (
  space_id INTEGER NOT NULL,
  pro_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (space_id, pro_id)
);

CREATE TABLE IF NOT EXISTS handoffs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER NOT NULL,
  from_pro INTEGER NOT NULL,
  to_pro INTEGER,
  status TEXT NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto','aceito','aprovado','recusado','cancelado')),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  space_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  area_m2 REAL,
  equipment TEXT NOT NULL DEFAULT '[]',
  professions TEXT NOT NULL DEFAULT '[]',
  activities TEXT,
  rules TEXT,
  price REAL,
  price_unit TEXT NOT NULL DEFAULT 'turno',
  instant INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  number TEXT,
  valid_until TEXT,
  file_name TEXT,
  data TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  read_at TEXT,
  UNIQUE (user_id, kind, ref)
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, id);
CREATE INDEX IF NOT EXISTS idx_documents_user ON documents (user_id);
CREATE INDEX IF NOT EXISTS idx_rooms_space ON rooms (space_id);

CREATE INDEX IF NOT EXISTS idx_listings_status ON listings (status, kind);
CREATE INDEX IF NOT EXISTS idx_likes_listing ON likes (listing_id);
CREATE INDEX IF NOT EXISTS idx_messages_match ON messages (match_id);
`;

// Colunas acrescentadas depois da primeira versão (bancos já existentes recebem via ALTER).
export const COLUMNS = [
  ['listings', 'details', 'TEXT'],
  ['listings', 'room_id', 'INTEGER'],
  ['listings', 'series_id', 'TEXT'],
  ['matches', 'paid_at', 'TEXT'],
  ['matches', 'released_at', 'TEXT'],
  ['matches', 'checkin_at', 'TEXT'],
  ['matches', 'checkout_at', 'TEXT'],
  ['matches', 'no_show', 'INTEGER NOT NULL DEFAULT 0'],
  ['matches', 'cancel_reason', 'TEXT'],
  ['matches', 'cancelled_by', 'INTEGER'],
  ['users', 'verified_at', 'TEXT'],
  ['space_photos', 'room_id', 'INTEGER'],
  ['ratings', 'criteria', 'TEXT'],
  ['spaces', 'policy', 'TEXT'],
  ['matches', 'terms_accepted_at', 'TEXT'],
  ['users', 'parent_id', 'INTEGER'],
  ['rooms', 'checklist', 'TEXT'],
];
export function migrate(sql) {
  for (const [table, col, type] of COLUMNS) {
    const has = sql.exec(`SELECT 1 FROM pragma_table_info('${table}') WHERE name = ?`, col).toArray().length > 0;
    if (!has) sql.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
  }
}
