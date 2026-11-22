import { Hono } from 'hono';
import { hashPassword, randomHex, distanceKm, parseJSON, today, span, hasEnded, overlaps, dayOf, shiftOf } from './lib.js';
import { seedDemo, seedRegion, seedPhotos, seedRoomsDemo, recenterDemo, DEFAULT_CENTER, DEMO_PASSWORD } from './seed.js';
import { SCHEMA } from './schema.js';
import { netFor, PROFESSIONS, SPACE_TYPES } from '../src/shared/catalog.js';

const app = new Hono();

// ---------- helpers de banco ----------
const clean = (args) => args.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
const all = (c, q, ...a) => c.env.db.ctx.storage.sql.exec(q, ...clean(a)).toArray();
const one = (c, q, ...a) => all(c, q, ...a)[0] || null;
const run = (c, q, ...a) => {
  c.env.db.ctx.storage.sql.exec(q, ...clean(a));
  return one(c, 'SELECT last_insert_rowid() AS id').id;
};

const fee = (c) => Number(one(c, "SELECT value FROM settings WHERE key='fee_pct'")?.value ?? 15);
const err = (c, status, message) => c.json({ error: message }, status);

const ratingOf = (c, userId) => {
  const r = one(c, 'SELECT AVG(stars) AS avg, COUNT(*) AS n FROM ratings WHERE to_user = ?', userId);
  return { avg: r?.avg ? Math.round(r.avg * 10) / 10 : null, count: r?.n || 0 };
};

const proRow = (c, id) => one(c, 'SELECT u.id, u.name, u.email, u.phone, u.verified, p.* FROM users u JOIN professionals p ON p.user_id = u.id WHERE u.id = ?', id);
const spaceRow = (c, id) => one(c, 'SELECT u.id, u.name, u.email, u.phone, u.verified, s.* FROM users u JOIN spaces s ON s.user_id = u.id WHERE u.id = ?', id);

// A localização exata do profissional nunca sai da API para terceiros:
// só a região (centro de uma célula de ~3 km) e a distância arredondada.
const REGION_STEP = 0.03; // graus (~3,3 km)
export const REGION_RADIUS_KM = 2.5;
const regionOf = (lat, lng) => (lat == null ? null : {
  lat: Math.floor(lat / REGION_STEP) * REGION_STEP + REGION_STEP / 2,
  lng: Math.floor(lng / REGION_STEP) * REGION_STEP + REGION_STEP / 2,
  radius_km: REGION_RADIUS_KM,
});

function publicPro(c, p, { withContact = false, distance = null, self = false } = {}) {
  if (!p) return null;
  return {
    id: p.id, name: p.name, verified: !!p.verified, profession: p.profession, specialties: parseJSON(p.specialties),
    council: p.council, reg_number: p.reg_number, reg_uf: p.reg_uf, bio: p.bio, education: p.education,
    experience: p.experience, procedures: p.procedures, city_label: p.city_label, radius_km: p.radius_km,
    min_rate: p.min_rate, available_days: parseJSON(p.available_days), available_shifts: parseJSON(p.available_shifts),
    distance_km: distance !== null ? Math.max(1, Math.round(distance)) : null, rating: ratingOf(c, p.id),
    region: regionOf(p.lat, p.lng),
    ...(withContact ? { email: p.email, phone: p.phone } : {}),
    ...(self ? { lat: p.lat, lng: p.lng } : {}),
  };
}

const MAX_PHOTOS = 8;
const photoUrl = (p) => (p.data.startsWith('/') ? p.data : `/api/photos/${p.id}`);
const photosOf = (c, spaceId) => all(c, 'SELECT id, substr(data, 1, 80) AS data FROM space_photos WHERE space_id = ? ORDER BY id', spaceId).map((p) => ({ id: p.id, url: photoUrl(p) }));

function publicSpace(c, s, { withContact = false } = {}) {
  if (!s) return null;
  const photos = photosOf(c, s.id);
  return {
    photos: photos.map((p) => p.url),
    ...(withContact ? { photo_items: photos } : {}),
    id: s.id, name: s.name, verified: !!s.verified, space_type: s.space_type, description: s.description,
    city_label: s.city_label, lat: s.lat, lng: s.lng, structure: parseJSON(s.structure),
    specialties_offered: parseJSON(s.specialties_offered), specialties_sought: parseJSON(s.specialties_sought),
    rating: ratingOf(c, s.id),
    // O endereço exato e os contatos só aparecem depois do match
    ...(withContact ? { address: s.address, email: s.email, phone: s.phone } : {}),
  };
}

function listingOut(l, feePct) {
  const isPlantao = l.kind === 'plantao';
  return {
    id: l.id, space_id: l.space_id, kind: l.kind, title: l.title, profession: l.profession, specialty: l.specialty,
    date: l.date, start_time: l.start_time, end_time: l.end_time, patients: l.patients, price: l.price,
    urgent: !!l.urgent, description: l.description, status: l.status, created_at: l.created_at,
    fee_pct: feePct,
    // Plantão: clínica paga V, plataforma fica com V×T, profissional recebe L.
    // Sala: profissional paga o preço, locador recebe preço − taxa.
    fee_value: Math.round(l.price * feePct) / 100,
    net: netFor(l.price, feePct),
    pro_receives: isPlantao ? netFor(l.price, feePct) : null,
    pro_pays: isPlantao ? null : l.price,
  };
}

// ---------- inicialização ----------
let ready = false;
async function ensureDb(c) {
  if (ready) return;
  c.env.db.ctx.storage.sql.exec(SCHEMA);
  const n = one(c, 'SELECT COUNT(*) AS n FROM users').n;
  if (n === 0) await seedDemo(c.env.db, DEFAULT_CENTER);
  // Dados extras espalhados pela Grande São Paulo (aditivo; não apaga nada).
  await seedRegion(c.env.db);
  seedRoomsDemo(c.env.db);
  seedPhotos(c.env.db);
  ready = true;
}

app.use('*', async (c, next) => {
  await ensureDb(c);
  const auth = c.req.header('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (token) {
    const u = one(c, 'SELECT u.id, u.email, u.role, u.name, u.phone, u.verified, u.is_demo FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?', token);
    if (u) c.set('user', u);
  }
  await next();
});

app.onError((e, c) => {
  console.error(e);
  return err(c, 500, 'Erro interno: ' + e.message);
});

const need = (role) => async (c, next) => {
  const u = c.get('user');
  if (!u) return err(c, 401, 'Faça login para continuar.');
  if (role && u.role !== role && u.role !== 'admin') return err(c, 403, 'Sem permissão para esta ação.');
  await next();
};

// ---------- públicos ----------
app.get('/api/meta', (c) => {
  const center = parseJSON(one(c, "SELECT value FROM settings WHERE key='center'")?.value, DEFAULT_CENTER);
  return c.json({
    fee_pct: fee(c), center, professions: PROFESSIONS, space_types: SPACE_TYPES,
    demo_password: DEMO_PASSWORD,
    demo_accounts: [
      { email: 'ana@demo.com', label: 'Dra. Ana Souza', role: 'Profissional (médica)' },
      { email: 'carlos@demo.com', label: 'Dr. Carlos Lima', role: 'Profissional (dentista)' },
      { email: 'clinica@demo.com', label: 'Clínica Vida Plena', role: 'Clínica (publica plantões)' },
      { email: 'salas@demo.com', label: 'Espaço Saúde Coworking', role: 'Locador (aluga salas)' },
      { email: 'admin@demo.com', label: 'Equipe Plantonistas', role: 'Painel administrativo' },
    ],
  });
});

// Traz os dados de demonstração para perto de quem está testando.
app.post('/api/demo/recenter', async (c) => {
  const b = await c.req.json();
  if (typeof b.lat !== 'number' || typeof b.lng !== 'number') return err(c, 400, 'Localização inválida.');
  recenterDemo(c.env.db, { lat: b.lat, lng: b.lng, label: b.label || 'Perto de você' });
  return c.json({ ok: true });
});

// ---------- autenticação ----------
app.post('/api/auth/register', async (c) => {
  const b = await c.req.json();
  const email = String(b.email || '').trim().toLowerCase();
  if (!email.includes('@')) return err(c, 400, 'Informe um e-mail válido.');
  if (String(b.password || '').length < 6) return err(c, 400, 'A senha precisa ter pelo menos 6 caracteres.');
  if (!['pro', 'space'].includes(b.role)) return err(c, 400, 'Escolha o tipo de conta.');
  if (!String(b.name || '').trim()) return err(c, 400, 'Informe o nome.');
  if (one(c, 'SELECT id FROM users WHERE email = ?', email)) return err(c, 409, 'Já existe uma conta com este e-mail.');
  const salt = randomHex(8);
  const hash = await hashPassword(b.password, salt);
  const id = run(c, 'INSERT INTO users (email, pass_hash, salt, role, name, phone) VALUES (?,?,?,?,?,?)', email, hash, salt, b.role, b.name.trim(), b.phone || null);
  if (b.role === 'pro') run(c, "INSERT INTO professionals (user_id, profession) VALUES (?, ?)", id, b.profession || 'medico');
  else run(c, "INSERT INTO spaces (user_id, space_type) VALUES (?, ?)", id, b.space_type || 'clinica');
  const token = randomHex(24);
  run(c, 'INSERT INTO sessions (token, user_id) VALUES (?,?)', token, id);
  return c.json({ token });
});

app.post('/api/auth/login', async (c) => {
  const b = await c.req.json();
  const u = one(c, 'SELECT * FROM users WHERE email = ?', String(b.email || '').trim().toLowerCase());
  if (!u || (await hashPassword(String(b.password || ''), u.salt)) !== u.pass_hash) return err(c, 401, 'E-mail ou senha incorretos.');
  const token = randomHex(24);
  run(c, 'INSERT INTO sessions (token, user_id) VALUES (?,?)', token, u.id);
  return c.json({ token });
});

app.post('/api/auth/logout', (c) => {
  const auth = c.req.header('Authorization') || '';
  if (auth.startsWith('Bearer ')) run(c, 'DELETE FROM sessions WHERE token = ?', auth.slice(7));
  return c.json({ ok: true });
});

// ---------- perfil ----------
function meOut(c) {
  const u = c.get('user');
  let profile = null;
  if (u.role === 'pro') {
    const p = proRow(c, u.id);
    profile = { ...publicPro(c, p, { withContact: true, self: true }) };
  } else if (u.role === 'space') {
    const s = spaceRow(c, u.id);
    profile = { ...publicSpace(c, s, { withContact: true }) };
  }
  // Espaços só ficam completos com localização e pelo menos uma foto do local de trabalho.
  const complete = u.role === 'admin' || (profile && profile.lat !== null && profile.lat !== undefined && (u.role !== 'space' || profile.photos.length > 0));
  return { user: u, profile, profile_complete: !!complete, fee_pct: fee(c) };
}

app.get('/api/me', need(), (c) => c.json(meOut(c)));

app.put('/api/me/profile', need(), async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  if (b.name) run(c, 'UPDATE users SET name = ?, phone = ? WHERE id = ?', b.name, b.phone || null, u.id);
  const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
  if (u.role === 'pro') {
    run(c,
      `UPDATE professionals SET profession=?, specialties=?, council=?, reg_number=?, reg_uf=?, bio=?, education=?, experience=?, procedures=?,
       lat=?, lng=?, city_label=?, radius_km=?, min_rate=?, available_days=?, available_shifts=? WHERE user_id=?`,
      b.profession, JSON.stringify(b.specialties || []), b.council, b.reg_number, b.reg_uf, b.bio, b.education, b.experience, b.procedures,
      num(b.lat), num(b.lng), b.city_label, num(b.radius_km) ?? 15, num(b.min_rate) ?? 0,
      JSON.stringify(b.available_days || []), JSON.stringify(b.available_shifts || []), u.id);
  } else if (u.role === 'space') {
    run(c,
      `UPDATE spaces SET space_type=?, description=?, address=?, lat=?, lng=?, city_label=?, structure=?, specialties_offered=?, specialties_sought=? WHERE user_id=?`,
      b.space_type, b.description, b.address, num(b.lat), num(b.lng), b.city_label,
      JSON.stringify(b.structure || []), JSON.stringify(b.specialties_offered || []), JSON.stringify(b.specialties_sought || []), u.id);
  }
  c.set('user', one(c, 'SELECT id, email, role, name, phone, verified, is_demo FROM users WHERE id = ?', u.id));
  return c.json(meOut(c));
});

// ---------- fotos do espaço ----------
app.post('/api/me/photos', need('space'), async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  const data = String(b.data || '');
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data)) return err(c, 400, 'Envie uma imagem JPG, PNG ou WebP.');
  if (data.length > 900000) return err(c, 400, 'Foto muito grande. Tente uma imagem menor.');
  if (one(c, 'SELECT COUNT(*) AS n FROM space_photos WHERE space_id = ?', u.id).n >= MAX_PHOTOS) return err(c, 400, `Limite de ${MAX_PHOTOS} fotos por espaço.`);
  run(c, 'INSERT INTO space_photos (space_id, data) VALUES (?, ?)', u.id, data);
  return c.json(meOut(c));
});

app.delete('/api/me/photos/:id', need('space'), (c) => {
  run(c, 'DELETE FROM space_photos WHERE id = ? AND space_id = ?', Number(c.req.param('id')), c.get('user').id);
  return c.json(meOut(c));
});

app.get('/api/photos/:id', (c) => {
  const p = one(c, 'SELECT data FROM space_photos WHERE id = ?', Number(c.req.param('id')));
  const m = p && /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(p.data);
  if (!m) return err(c, 404, 'Foto não encontrada.');
  const bin = Uint8Array.from(atob(m[2]), (ch) => ch.charCodeAt(0));
  return new Response(bin, { headers: { 'Content-Type': m[1], 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
});

// ---------- compatibilidade vaga × profissional ----------
// Devolve o motivo pelo qual o plantão não combina com o perfil, ou null se combina.
function mismatch(l, p) {
  if (l.kind !== 'plantao') return null;
  const specs = parseJSON(p.specialties);
  if (l.specialty && specs.length && !specs.includes(l.specialty)) return 'especialidade';
  const days = parseJSON(p.available_days);
  if (days.length && !days.includes(dayOf(l.date))) return 'dia';
  const shifts = parseJSON(p.available_shifts);
  if (shifts.length && !shifts.includes(shiftOf(l.start_time))) return 'turno';
  return null;
}
// Compromisso já confirmado do profissional que choca com o horário da vaga.
function conflictFor(c, proId, l, exceptMatchId = 0) {
  const rows = all(c, `SELECT l.id, l.title, l.date, l.start_time, l.end_time FROM matches m JOIN listings l ON l.id = m.listing_id
    WHERE m.pro_id = ? AND m.status = 'confirmado' AND m.id <> ? AND l.id <> ? AND l.date BETWEEN date(?, '-1 day') AND date(?, '+1 day')`, proId, exceptMatchId, l.id, l.date, l.date);
  return rows.find((o) => overlaps(l, o)) || null;
}
const conflictMsg = (o) => `Choque de horário com "${o.title}" (${o.date.split('-').reverse().join('/')}, ${o.start_time}–${o.end_time}).`;

// ---------- feed do profissional ----------
app.get('/api/feed', need('pro'), (c) => {
  const u = c.get('user');
  const p = proRow(c, u.id);
  if (!p || p.lat === null) return err(c, 400, 'Complete seu perfil com a localização para ver vagas.');
  const kind = c.req.query('kind') === 'sala' ? 'sala' : 'plantao';
  const showAll = c.req.query('showAll') === '1';
  const feePct = fee(c);
  const rows = all(c,
    `SELECT l.*, s.lat AS s_lat, s.lng AS s_lng,
       (SELECT value FROM likes WHERE listing_id = l.id AND pro_id = ? AND side = 'space') AS space_vote
     FROM listings l JOIN spaces s ON s.user_id = l.space_id
     WHERE l.status = 'aberta' AND l.kind = ? AND l.date >= ?
       AND (l.profession IS NULL OR l.profession = ?)
       AND NOT EXISTS (SELECT 1 FROM likes k WHERE k.listing_id = l.id AND k.pro_id = ? AND k.side = 'pro')`,
    u.id, kind, today(), p.profession, u.id);
  const items = [];
  let hiddenByProfile = 0;
  for (const l of rows) {
    const d = distanceKm(p.lat, p.lng, l.s_lat, l.s_lng);
    if (d === null || d > p.radius_km) continue;
    // Fora da especialidade, dos dias ou dos turnos do perfil só aparece se o espaço já curtiu.
    if (l.space_vote !== 'like' && mismatch(l, p)) { hiddenByProfile++; continue; }
    const out = listingOut(l, feePct);
    const clash = conflictFor(c, u.id, l);
    out.conflict = clash ? conflictMsg(clash) : null;
    out.below_min = kind === 'plantao' && out.net < p.min_rate;
    if (out.below_min && !showAll) continue;
    out.distance_km = Math.round(d * 10) / 10;
    out.space_interested = l.space_vote === 'like';
    out.space = publicSpace(c, spaceRow(c, l.space_id));
    items.push(out);
  }
  items.sort((a, b) => (b.urgent - a.urgent) || (b.space_interested - a.space_interested) || (a.distance_km - b.distance_km));
  const hidden = kind === 'plantao' && !showAll
    ? rows.filter((l) => {
        const d = distanceKm(p.lat, p.lng, l.s_lat, l.s_lng);
        return d !== null && d <= p.radius_km && netFor(l.price, feePct) < p.min_rate;
      }).length
    : 0;
  return c.json({ items, hidden_below_min: hidden, hidden_by_profile: hiddenByProfile, min_rate: p.min_rate, radius_km: p.radius_km, verified: !!p.verified });
});

function maybeMatch(c, listingId, proId) {
  const pro = one(c, "SELECT * FROM likes WHERE listing_id=? AND pro_id=? AND side='pro' AND value='like'", listingId, proId);
  const sp = one(c, "SELECT * FROM likes WHERE listing_id=? AND pro_id=? AND side='space' AND value='like'", listingId, proId);
  if (!pro || !sp) return null;
  const existing = one(c, 'SELECT id FROM matches WHERE listing_id=? AND pro_id=?', listingId, proId);
  if (existing) return existing.id;
  const l = one(c, 'SELECT * FROM listings WHERE id=?', listingId);
  const price = l.kind === 'plantao' && pro.counter_offer ? pro.counter_offer : l.price;
  return run(c, 'INSERT INTO matches (listing_id, pro_id, agreed_price, fee_pct) VALUES (?,?,?,?)', listingId, proId, price, fee(c));
}

app.post('/api/listings/:id/swipe', need('pro'), async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const b = await c.req.json();
  const l = one(c, "SELECT * FROM listings WHERE id=? AND status='aberta'", id);
  if (!l) return err(c, 404, 'Vaga não está mais disponível.');
  const value = b.value === 'like' ? 'like' : 'pass';
  const counter = value === 'like' && b.counter_offer ? Number(b.counter_offer) : null;
  run(c, `INSERT INTO likes (listing_id, pro_id, side, value, counter_offer) VALUES (?,?,'pro',?,?)
          ON CONFLICT (listing_id, pro_id, side) DO UPDATE SET value=excluded.value, counter_offer=excluded.counter_offer`, id, u.id, value, counter);
  const matchId = value === 'like' ? maybeMatch(c, id, u.id) : null;
  return c.json({ ok: true, match_id: matchId });
});

// Desfaz a última escolha (passar ou interesse) enquanto ela ainda não virou combinado.
app.delete('/api/listings/:id/swipe', need('pro'), (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const m = one(c, 'SELECT id, status FROM matches WHERE listing_id=? AND pro_id=?', id, u.id);
  if (m && m.status !== 'cancelado') return err(c, 409, 'Essa vaga já virou match. Para desistir, cancele pela conversa.');
  run(c, "DELETE FROM likes WHERE listing_id=? AND pro_id=? AND side='pro'", id, u.id);
  return c.json({ ok: true });
});

// Página pública da vaga (link para compartilhar): sem endereço, contatos ou posição exata.
app.get('/api/public/listings/:id', (c) => {
  const l = one(c, 'SELECT * FROM listings WHERE id=?', Number(c.req.param('id')));
  if (!l) return err(c, 404, 'Vaga não encontrada.');
  const s = publicSpace(c, spaceRow(c, l.space_id));
  const out = listingOut(l, fee(c));
  out.space = { name: s.name, space_type: s.space_type, city_label: s.city_label, verified: s.verified, rating: s.rating, photos: s.photos, structure: s.structure, description: s.description };
  return c.json(out);
});

// Atalho "Uber": vaga urgente, quem aceitar primeiro leva.
app.post('/api/listings/:id/accept-urgent', need('pro'), (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const l = one(c, "SELECT * FROM listings WHERE id=? AND urgent=1 AND kind='plantao'", id);
  if (!l) return err(c, 404, 'Vaga urgente não encontrada.');
  if (l.status !== 'aberta') return err(c, 409, 'Outro profissional aceitou esta vaga antes.');
  if (!u.verified) return err(c, 403, 'Só profissionais com registro verificado podem aceitar plantão urgente. Seu registro ainda está em análise.');
  const clash = conflictFor(c, u.id, l);
  if (clash) return err(c, 409, conflictMsg(clash) + ' Cancele o outro compromisso antes de aceitar.');
  run(c, "INSERT OR REPLACE INTO likes (listing_id, pro_id, side, value) VALUES (?,?,'pro','like')", id, u.id);
  run(c, "INSERT OR REPLACE INTO likes (listing_id, pro_id, side, value) VALUES (?,?,'space','like')", id, u.id);
  let matchId = one(c, 'SELECT id FROM matches WHERE listing_id=? AND pro_id=?', id, u.id)?.id;
  if (!matchId) matchId = run(c, 'INSERT INTO matches (listing_id, pro_id, agreed_price, fee_pct, via_urgent) VALUES (?,?,?,?,1)', id, u.id, l.price, fee(c));
  run(c, "UPDATE matches SET status='confirmado', confirmed_at=datetime('now') WHERE id=?", matchId);
  run(c, "UPDATE matches SET status='cancelado' WHERE listing_id=? AND id<>? AND status IN ('match')", id, matchId);
  run(c, "UPDATE listings SET status='preenchida' WHERE id=?", id);
  run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', matchId, l.space_id, 'Plantão urgente aceito e confirmado automaticamente. Obrigado! Envie aqui qualquer dúvida sobre o acesso.');
  return c.json({ ok: true, match_id: matchId });
});

// ---------- vagas do espaço ----------
app.get('/api/my/listings', need('space'), (c) => {
  const u = c.get('user');
  const feePct = fee(c);
  const rows = all(c,
    `SELECT l.*,
       (SELECT COUNT(*) FROM likes k WHERE k.listing_id=l.id AND k.side='pro' AND k.value='like') AS interested,
       (SELECT COUNT(*) FROM matches m WHERE m.listing_id=l.id AND m.status<>'cancelado') AS matches
     FROM listings l WHERE l.space_id = ? ORDER BY l.status='aberta' DESC, l.date ASC`, u.id);
  return c.json({ items: rows.map((l) => ({ ...listingOut(l, feePct), interested: l.interested, matches: l.matches })) });
});

function validListing(b) {
  if (!['plantao', 'sala'].includes(b.kind)) return 'Tipo de vaga inválido.';
  if (!String(b.title || '').trim()) return 'Informe um título.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) return 'Informe a data.';
  if (!b.start_time || !b.end_time) return 'Informe o horário.';
  if (!(Number(b.price) > 0)) return 'Informe um valor maior que zero.';
  if (b.kind === 'sala' && b.end_time <= b.start_time) return 'O fim precisa ser depois do início.';
  if (b.date < today()) return 'Escolha uma data de hoje em diante.';
  if (b.kind === 'plantao' && !b.profession) return 'Escolha a profissão do plantão.';
  return null;
}

app.post('/api/listings', need('space'), async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  const e = validListing(b);
  if (e) return err(c, 400, e);
  if (photosOf(c, u.id).length === 0) return err(c, 400, 'Adicione pelo menos uma foto do local de trabalho no seu perfil antes de publicar.');
  const id = run(c,
    `INSERT INTO listings (space_id, kind, title, profession, specialty, date, start_time, end_time, patients, price, urgent, description)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    u.id, b.kind, b.title.trim(), b.profession || null, b.specialty || null, b.date, b.start_time, b.end_time,
    b.patients ? Number(b.patients) : null, Number(b.price), b.kind === 'plantao' && b.urgent ? 1 : 0, b.description || null);
  return c.json({ id });
});

app.put('/api/listings/:id', need('space'), async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const l = one(c, 'SELECT * FROM listings WHERE id=? AND space_id=?', id, u.id);
  if (!l) return err(c, 404, 'Vaga não encontrada.');
  const b = await c.req.json();
  const e = validListing({ ...b, kind: l.kind });
  if (e) return err(c, 400, e);
  run(c, `UPDATE listings SET title=?, profession=?, specialty=?, date=?, start_time=?, end_time=?, patients=?, price=?, urgent=?, description=? WHERE id=?`,
    b.title.trim(), b.profession || null, b.specialty || null, b.date, b.start_time, b.end_time, b.patients ? Number(b.patients) : null,
    Number(b.price), l.kind === 'plantao' && b.urgent ? 1 : 0, b.description || null, id);
  return c.json({ ok: true });
});

app.post('/api/listings/:id/cancel', need('space'), async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const l = one(c, 'SELECT * FROM listings WHERE id=? AND space_id=?', id, u.id);
  if (!l) return err(c, 404, 'Vaga não encontrada.');
  const b = await c.req.json().catch(() => ({}));
  const reason = String(b.reason || '').trim().slice(0, 300);
  if (reason.length < 3) return err(c, 400, 'Informe o motivo do cancelamento.');
  // Avisa na conversa todo mundo que já tinha combinado ou estava conversando.
  for (const m of all(c, "SELECT id FROM matches WHERE listing_id=? AND status IN ('match','confirmado')", id)) {
    run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m.id, u.id, `${l.kind === 'plantao' ? 'Esta vaga foi cancelada' : 'Este horário foi cancelado'} pelo espaço. Motivo: ${reason}`);
  }
  run(c, "UPDATE listings SET status='cancelada' WHERE id=?", id);
  run(c, "UPDATE matches SET status='cancelado' WHERE listing_id=? AND status IN ('match','confirmado')", id);
  return c.json({ ok: true });
});

app.get('/api/listings/:id', need(), (c) => {
  const id = Number(c.req.param('id'));
  const l = one(c, 'SELECT * FROM listings WHERE id=?', id);
  if (!l) return err(c, 404, 'Vaga não encontrada.');
  const u = c.get('user');
  const out = listingOut(l, fee(c));
  out.space = publicSpace(c, spaceRow(c, l.space_id));
  if (u.role === 'pro') {
    const p = proRow(c, u.id);
    const d = distanceKm(p?.lat, p?.lng, out.space.lat, out.space.lng);
    out.distance_km = d !== null ? Math.round(d * 10) / 10 : null;
  }
  return c.json(out);
});

// Candidatos para uma vaga, do mais próximo para o mais distante.
app.get('/api/listings/:id/candidates', need('space'), (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const l = one(c, 'SELECT * FROM listings WHERE id=? AND space_id=?', id, u.id);
  if (!l) return err(c, 404, 'Vaga não encontrada.');
  const s = spaceRow(c, u.id);
  const feePct = fee(c);
  const net = netFor(l.price, feePct);
  const rows = all(c,
    `SELECT u.id, u.name, u.email, u.phone, u.verified, p.*,
       (SELECT value FROM likes WHERE listing_id=? AND pro_id=u.id AND side='pro') AS pro_vote,
       (SELECT counter_offer FROM likes WHERE listing_id=? AND pro_id=u.id AND side='pro') AS counter_offer
     FROM users u JOIN professionals p ON p.user_id = u.id
     WHERE u.role='pro' AND p.lat IS NOT NULL AND (? IS NULL OR p.profession = ?)
       AND NOT EXISTS (SELECT 1 FROM likes k WHERE k.listing_id=? AND k.pro_id=u.id AND k.side='space')`,
    id, id, l.profession, l.profession, id);
  const items = [];
  for (const p of rows) {
    if (p.pro_vote === 'pass') continue;
    const d = distanceKm(s.lat, s.lng, p.lat, p.lng);
    if (d === null) continue;
    const liked = p.pro_vote === 'like';
    // Fora do raio do profissional ou abaixo do mínimo só aparece se ele mesmo curtiu.
    if (!liked && d > p.radius_km) continue;
    if (!liked && l.kind === 'plantao' && net < p.min_rate) continue;
    // Especialidade, dias e turnos do perfil; quem já curtiu a vaga aparece mesmo assim.
    if (!liked && mismatch(l, p)) continue;
    const clash = conflictFor(c, p.id, l);
    if (clash && !liked) continue;
    items.push({ ...publicPro(c, p, { distance: d }), pro_interested: liked, counter_offer: p.counter_offer, conflict: clash ? 'Já tem compromisso confirmado neste horário.' : null });
  }
  items.sort((a, b) => (b.pro_interested - a.pro_interested) || (a.distance_km - b.distance_km));
  return c.json({ listing: listingOut(l, feePct), items });
});

app.post('/api/listings/:id/candidates/:proId/swipe', need('space'), async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const proId = Number(c.req.param('proId'));
  const l = one(c, "SELECT * FROM listings WHERE id=? AND space_id=? AND status='aberta'", id, u.id);
  if (!l) return err(c, 404, 'Vaga não está aberta.');
  const b = await c.req.json();
  const value = b.value === 'like' ? 'like' : 'pass';
  run(c, `INSERT INTO likes (listing_id, pro_id, side, value) VALUES (?,?,'space',?)
          ON CONFLICT (listing_id, pro_id, side) DO UPDATE SET value=excluded.value`, id, proId, value);
  const matchId = value === 'like' ? maybeMatch(c, id, proId) : null;
  return c.json({ ok: true, match_id: matchId });
});

// Profissionais perto do espaço (para o mapa do espaço). Posição aproximada, sem contatos.
app.get('/api/nearby-pros', need('space'), (c) => {
  const u = c.get('user');
  const s = spaceRow(c, u.id);
  if (!s || s.lat === null) return err(c, 400, 'Complete o perfil com a localização.');
  const maxKm = Math.min(Number(c.req.query('km')) || 60, 100);
  const rows = all(c, "SELECT u.id, u.name, u.email, u.phone, u.verified, p.* FROM users u JOIN professionals p ON p.user_id=u.id WHERE u.role='pro' AND p.lat IS NOT NULL");
  const items = [];
  for (const p of rows) {
    const d = distanceKm(s.lat, s.lng, p.lat, p.lng);
    if (d === null || d > maxKm) continue;
    items.push({ ...publicPro(c, p, { distance: d }), reaches_you: d <= p.radius_km });
  }
  items.sort((a, b) => a.distance_km - b.distance_km);
  return c.json({ items, center: { lat: s.lat, lng: s.lng }, km: maxKm });
});

// Perfil público de profissional
app.get('/api/pros/:id', need(), (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const p = proRow(c, id);
  if (!p) return err(c, 404, 'Profissional não encontrado.');
  const matched = u.role === 'admin' || u.id === id ||
    !!one(c, "SELECT m.id FROM matches m JOIN listings l ON l.id=m.listing_id WHERE m.pro_id=? AND l.space_id=? AND m.status<>'cancelado'", id, u.id);
  let distance = null;
  if (u.role === 'space') {
    const s = spaceRow(c, u.id);
    distance = distanceKm(s?.lat, s?.lng, p.lat, p.lng);
  }
  return c.json(publicPro(c, p, { withContact: matched, distance }));
});

// ---------- matches ----------
function matchOut(c, m, viewer) {
  const l = one(c, 'SELECT * FROM listings WHERE id=?', m.listing_id);
  const feePct = m.fee_pct;
  const fee_value = Math.round(m.agreed_price * feePct) / 100;
  const pro = publicPro(c, proRow(c, m.pro_id), { withContact: m.status !== 'cancelado' });
  const space = publicSpace(c, spaceRow(c, l.space_id), { withContact: m.status !== 'cancelado' });
  const last = one(c, 'SELECT body, sender_id, created_at FROM messages WHERE match_id=? ORDER BY id DESC LIMIT 1', m.id);
  const myRating = one(c, 'SELECT stars FROM ratings WHERE match_id=? AND from_user=?', m.id, viewer.id);
  return {
    id: m.id, status: m.status, via_urgent: !!m.via_urgent, created_at: m.created_at, confirmed_at: m.confirmed_at,
    ended: hasEnded(l), starts_at: span(l)[0], ends_at: span(l)[1],
    listing: listingOut(l, feePct),
    price: {
      agreed: m.agreed_price, fee_pct: feePct, fee_value,
      net: Math.round((m.agreed_price - fee_value) * 100) / 100,
      // plantão: clínica paga "agreed", profissional recebe "net"
      // sala: profissional paga "agreed", locador recebe "net"
    },
    pro, space, last_message: last, my_rating: myRating?.stars || null,
  };
}

const matchFor = (c, id) => {
  const u = c.get('user');
  const m = one(c, 'SELECT m.*, l.space_id FROM matches m JOIN listings l ON l.id=m.listing_id WHERE m.id=?', id);
  if (!m) return null;
  if (u.role !== 'admin' && m.pro_id !== u.id && m.space_id !== u.id) return null;
  return m;
};

app.get('/api/matches', need(), (c) => {
  const u = c.get('user');
  const rows = u.role === 'pro'
    ? all(c, 'SELECT m.* FROM matches m WHERE m.pro_id=? ORDER BY m.id DESC', u.id)
    : all(c, 'SELECT m.* FROM matches m JOIN listings l ON l.id=m.listing_id WHERE l.space_id=? ORDER BY m.id DESC', u.id);
  return c.json({ items: rows.map((m) => matchOut(c, m, u)) });
});

app.get('/api/matches/:id', need(), (c) => {
  const m = matchFor(c, Number(c.req.param('id')));
  if (!m) return err(c, 404, 'Match não encontrado.');
  const msgs = all(c, 'SELECT id, sender_id, body, created_at FROM messages WHERE match_id=? ORDER BY id ASC', m.id);
  return c.json({ ...matchOut(c, m, c.get('user')), messages: msgs });
});

app.post('/api/matches/:id/messages', need(), async (c) => {
  const m = matchFor(c, Number(c.req.param('id')));
  if (!m) return err(c, 404, 'Match não encontrado.');
  if (m.status === 'cancelado') return err(c, 400, 'Este match foi cancelado.');
  const b = await c.req.json();
  const body = String(b.body || '').trim().slice(0, 2000);
  if (!body) return err(c, 400, 'Mensagem vazia.');
  const id = run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m.id, c.get('user').id, body);
  return c.json({ id });
});

app.post('/api/matches/:id/confirm', need('space'), (c) => {
  const m = matchFor(c, Number(c.req.param('id')));
  if (!m) return err(c, 404, 'Match não encontrado.');
  if (m.status !== 'match') return err(c, 400, 'Este match não pode ser confirmado.');
  const l = one(c, 'SELECT * FROM listings WHERE id=?', m.listing_id);
  if (l.status !== 'aberta') return err(c, 409, 'A vaga já foi preenchida ou cancelada.');
  if (conflictFor(c, m.pro_id, l, m.id)) return err(c, 409, 'Este profissional já tem outro compromisso confirmado neste horário.');
  run(c, "UPDATE matches SET status='confirmado', confirmed_at=datetime('now') WHERE id=?", m.id);
  run(c, "UPDATE matches SET status='cancelado' WHERE listing_id=? AND id<>? AND status='match'", m.listing_id, m.id);
  run(c, "UPDATE listings SET status='preenchida' WHERE id=?", m.listing_id);
  run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m.id, c.get('user').id,
    `${l.kind === 'plantao' ? 'Plantão' : 'Reserva'} confirmado(a) para ${l.date.split('-').reverse().join('/')}, das ${l.start_time} às ${l.end_time}. Valor travado.`);
  return c.json({ ok: true });
});

app.post('/api/matches/:id/complete', need(), (c) => {
  const m = matchFor(c, Number(c.req.param('id')));
  if (!m) return err(c, 404, 'Match não encontrado.');
  if (m.status !== 'confirmado') return err(c, 400, 'Só é possível concluir depois de confirmado.');
  const l = one(c, 'SELECT * FROM listings WHERE id=?', m.listing_id);
  if (!hasEnded(l)) return err(c, 400, `Só dá para concluir depois do fim do ${l.kind === 'plantao' ? 'plantão' : 'horário reservado'}.`);
  run(c, "UPDATE matches SET status='concluido' WHERE id=?", m.id);
  return c.json({ ok: true });
});

app.post('/api/matches/:id/cancel', need(), async (c) => {
  const u = c.get('user');
  const m = matchFor(c, Number(c.req.param('id')));
  if (!m) return err(c, 404, 'Match não encontrado.');
  if (m.status === 'concluido') return err(c, 400, 'Plantão já concluído.');
  if (m.status === 'cancelado') return err(c, 400, 'Já estava cancelado.');
  const b = await c.req.json().catch(() => ({}));
  const reason = String(b.reason || '').trim().slice(0, 300);
  if (reason.length < 3) return err(c, 400, 'Informe o motivo do cancelamento.');
  const l = one(c, 'SELECT * FROM listings WHERE id=?', m.listing_id);
  const what = m.status === 'confirmado' ? (l.kind === 'plantao' ? 'o plantão confirmado' : 'a reserva confirmada') : (l.kind === 'plantao' ? 'a conversa sobre o plantão' : 'o pedido da sala');
  // A outra parte vê o aviso e o motivo na conversa.
  run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m.id, u.id, `Cancelei ${what}. Motivo: ${reason}`);
  run(c, "UPDATE matches SET status='cancelado' WHERE id=?", m.id);
  let reopened = false;
  if (m.status === 'confirmado') {
    // Reabre a vaga; plantão que ainda não começou volta como urgente para cobrir rápido.
    const urgent = l.kind === 'plantao' && !hasEnded(l) ? 1 : l.urgent;
    run(c, "UPDATE listings SET status='aberta', urgent=? WHERE id=? AND status='preenchida'", urgent, m.listing_id);
    // O profissional que saiu não recebe a mesma vaga de novo.
    run(c, "DELETE FROM likes WHERE listing_id=? AND pro_id=? AND side='space'", m.listing_id, m.pro_id);
    run(c, "UPDATE likes SET value='pass' WHERE listing_id=? AND pro_id=? AND side='pro'", m.listing_id, m.pro_id);
    reopened = true;
  }
  return c.json({ ok: true, reopened });
});

app.post('/api/matches/:id/rate', need(), async (c) => {
  const u = c.get('user');
  const m = matchFor(c, Number(c.req.param('id')));
  if (!m) return err(c, 404, 'Match não encontrado.');
  if (!['confirmado', 'concluido'].includes(m.status)) return err(c, 400, 'Avalie depois que o plantão for confirmado.');
  const l = one(c, 'SELECT * FROM listings WHERE id=?', m.listing_id);
  if (!hasEnded(l)) return err(c, 400, 'A avaliação abre depois do fim do horário combinado.');
  const b = await c.req.json();
  const stars = Math.max(1, Math.min(5, Number(b.stars) || 0));
  const to = u.id === m.pro_id ? m.space_id : m.pro_id;
  run(c, `INSERT INTO ratings (match_id, from_user, to_user, stars, comment) VALUES (?,?,?,?,?)
          ON CONFLICT (match_id, from_user) DO UPDATE SET stars=excluded.stars, comment=COALESCE(excluded.comment, ratings.comment)`, m.id, u.id, to, stars, b.comment ? String(b.comment).slice(0, 500) : null);
  return c.json({ ok: true });
});

// ---------- painel administrativo ----------
app.get('/api/admin/overview', need('admin'), (c) => {
  const feePct = fee(c);
  const count = (q) => one(c, q).n;
  const gmv = one(c, "SELECT COALESCE(SUM(agreed_price),0) AS v, COALESCE(SUM(agreed_price*fee_pct/100),0) AS f FROM matches WHERE status IN ('confirmado','concluido')");
  return c.json({
    fee_pct: feePct,
    center: parseJSON(one(c, "SELECT value FROM settings WHERE key='center'")?.value, DEFAULT_CENTER),
    stats: {
      pros: count("SELECT COUNT(*) AS n FROM users WHERE role='pro'"),
      spaces: count("SELECT COUNT(*) AS n FROM users WHERE role='space'"),
      pending: count("SELECT COUNT(*) AS n FROM users WHERE role IN ('pro','space') AND verified=0"),
      open_listings: count("SELECT COUNT(*) AS n FROM listings WHERE status='aberta'"),
      matches: count("SELECT COUNT(*) AS n FROM matches"),
      confirmed: count("SELECT COUNT(*) AS n FROM matches WHERE status IN ('confirmado','concluido')"),
      gmv: Math.round(gmv.v * 100) / 100,
      revenue: Math.round(gmv.f * 100) / 100,
    },
    users: all(c, `SELECT u.id, u.name, u.email, u.role, u.verified, u.created_at,
                     p.profession, p.council, p.reg_number, p.reg_uf, s.space_type
                   FROM users u LEFT JOIN professionals p ON p.user_id=u.id LEFT JOIN spaces s ON s.user_id=u.id
                   WHERE u.role <> 'admin' ORDER BY u.verified ASC, u.id DESC`),
    listings: all(c, `SELECT l.id, l.kind, l.title, l.date, l.price, l.status, l.urgent, u.name AS space_name
                      FROM listings l JOIN users u ON u.id=l.space_id ORDER BY l.id DESC LIMIT 100`).map((l) => ({ ...l, net: netFor(l.price, feePct) })),
  });
});

app.post('/api/admin/users/:id/verify', need('admin'), async (c) => {
  const b = await c.req.json();
  run(c, 'UPDATE users SET verified=? WHERE id=?', b.verified ? 1 : 0, Number(c.req.param('id')));
  return c.json({ ok: true });
});

app.put('/api/admin/settings', need('admin'), async (c) => {
  const b = await c.req.json();
  const v = Number(b.fee_pct);
  if (!(v >= 0 && v <= 50)) return err(c, 400, 'A taxa deve ficar entre 0% e 50%.');
  run(c, "INSERT OR REPLACE INTO settings (key, value) VALUES ('fee_pct', ?)", String(v));
  return c.json({ ok: true });
});

app.post('/api/admin/reset', need('admin'), async (c) => {
  const center = parseJSON(one(c, "SELECT value FROM settings WHERE key='center'")?.value, DEFAULT_CENTER);
  for (const t of ['users', 'sessions', 'professionals', 'spaces', 'space_photos', 'listings', 'likes', 'matches', 'messages', 'ratings', 'settings']) {
    c.env.db.ctx.storage.sql.exec(`DELETE FROM ${t}`);
  }
  await seedDemo(c.env.db, center);
  await seedRegion(c.env.db);
  seedRoomsDemo(c.env.db);
  seedPhotos(c.env.db);
  return c.json({ ok: true });
});

app.all('/api/*', (c) => err(c, 404, 'Rota não encontrada.'));

export default app;
