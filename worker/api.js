import { Hono } from 'hono';
import { hashPassword, randomHex, distanceKm, parseJSON, today, span, hasEnded, overlaps, dayOf, shiftOf, nowBR } from './lib.js';
import { seedDemo, seedRegion, seedPhotos, seedRoomsDemo, seedSheetsDemo, seedRetentionDemo, recenterDemo, DEFAULT_CENTER, DEMO_PASSWORD } from './seed.js';
import { SCHEMA, migrate } from './schema.js';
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
  // Média por critério (pontualidade, pagamento em dia…) e os comentários mais recentes.
  const sums = {};
  for (const row of all(c, 'SELECT criteria FROM ratings WHERE to_user = ? AND criteria IS NOT NULL', userId)) {
    for (const [k, v] of Object.entries(parseJSON(row.criteria, {}))) { (sums[k] = sums[k] || [0, 0]); sums[k][0] += v; sums[k][1]++; }
  }
  const criteria = Object.fromEntries(Object.entries(sums).map(([k, [t, n]]) => [k, Math.round((t / n) * 10) / 10]));
  const comments = all(c, 'SELECT stars, comment FROM ratings WHERE to_user = ? AND comment IS NOT NULL ORDER BY id DESC LIMIT 3', userId);
  return { avg: r?.avg ? Math.round(r.avg * 10) / 10 : null, count: r?.n || 0, criteria, comments };
};

const proRow = (c, id) => one(c, 'SELECT u.id, u.name, u.email, u.phone, u.verified, u.verified_at, p.* FROM users u JOIN professionals p ON p.user_id = u.id WHERE u.id = ?', id);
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
    ...(withContact ? { email: p.email, phone: p.phone, documents: docsOf(c, p.id) } : {}),
    verified_at: p.verified_at || null,
    ...(self ? { lat: p.lat, lng: p.lng } : {}),
  };
}

const MAX_PHOTOS = 8;
// Reputação de pagamento do espaço nos plantões: quanto foi pago até o fim do plantão e o atraso médio.
function payRep(c, spaceId) {
  const rows = all(c, `SELECT m.paid_at, l.date, l.start_time, l.end_time FROM matches m JOIN listings l ON l.id = m.listing_id
    WHERE l.space_id = ? AND l.kind = 'plantao' AND m.status IN ('confirmado','concluido')`, spaceId).filter((r) => hasEnded(r));
  if (!rows.length) return { count: 0, on_time_pct: null, avg_delay_days: null };
  let onTime = 0; let delay = 0; let late = 0;
  for (const r of rows) {
    const end = new Date(span(r)[1] + ':00Z').getTime() + 3 * 3600 * 1000; // fim em UTC
    const paid = r.paid_at ? new Date(r.paid_at.replace(' ', 'T') + 'Z').getTime() : Date.now();
    // Em dia: pago até 24h depois do fim.
    if (r.paid_at && paid <= end + 86400000) onTime++;
    else { late++; delay += Math.max(0, (paid - end) / 86400000); }
  }
  return { count: rows.length, on_time_pct: Math.round((onTime / rows.length) * 100), avg_delay_days: late ? Math.round((delay / late) * 10) / 10 : 0 };
}
const photoUrl = (p) => (p.data.startsWith('/') ? p.data : `/api/photos/${p.id}`);
const photosOf = (c, spaceId) => all(c, 'SELECT id, substr(data, 1, 80) AS data FROM space_photos WHERE space_id = ? ORDER BY id', spaceId).map((p) => ({ id: p.id, url: photoUrl(p) }));

function publicSpace(c, s, { withContact = false } = {}) {
  if (!s) return null;
  const photos = photosOf(c, s.id);
  return {
    photos: photos.map((p) => p.url),
    policy: { cancel: 'moderada', deposit: 0, units: [], ...parseJSON(s.policy, {}) },
    pay_rep: payRep(c, s.id),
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
    details: parseJSON(l.details, {}), room_id: l.room_id || null, series_id: l.series_id || null,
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
  migrate(c.env.db.ctx.storage.sql);
  const n = one(c, 'SELECT COUNT(*) AS n FROM users').n;
  if (n === 0) await seedDemo(c.env.db, DEFAULT_CENTER);
  // Dados extras espalhados pela Grande São Paulo (aditivo; não apaga nada).
  await seedRegion(c.env.db);
  seedRoomsDemo(c.env.db);
  seedPhotos(c.env.db);
  seedSheetsDemo(c.env.db);
  seedRetentionDemo(c.env.db);
  ready = true;
}

app.use('*', async (c, next) => {
  await ensureDb(c);
  const auth = c.req.header('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (token) {
    let u = one(c, 'SELECT u.id, u.email, u.role, u.name, u.phone, u.verified, u.is_demo, u.parent_id FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?', token);
    // Gestor convidado: age em nome do espaço principal, com o mesmo painel.
    if (u?.parent_id) {
      const owner = one(c, 'SELECT id, email, role, name, phone, verified, is_demo FROM users WHERE id = ?', u.parent_id);
      if (owner) u = { ...owner, member: { id: u.id, name: u.name, email: u.email } };
    }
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
      `UPDATE spaces SET space_type=?, description=?, address=?, lat=?, lng=?, city_label=?, structure=?, specialties_offered=?, specialties_sought=?, policy=? WHERE user_id=?`,
      b.space_type, b.description, b.address, num(b.lat), num(b.lng), b.city_label,
      JSON.stringify(b.structure || []), JSON.stringify(b.specialties_offered || []), JSON.stringify(b.specialties_sought || []),
      JSON.stringify({
        cancel: ['flexivel', 'moderada', 'rigida'].includes(b.policy?.cancel) ? b.policy.cancel : 'moderada',
        deposit: Math.max(0, Number(b.policy?.deposit) || 0),
        units: (Array.isArray(b.policy?.units) ? b.policy.units : []).map((x) => String(x).trim().slice(0, 60)).filter(Boolean).slice(0, 12),
      }), u.id);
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
  const roomId = b.room_id && one(c, 'SELECT id FROM rooms WHERE id=? AND space_id=?', Number(b.room_id), u.id) ? Number(b.room_id) : null;
  run(c, 'INSERT INTO space_photos (space_id, data, room_id) VALUES (?, ?, ?)', u.id, data, roomId);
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

// ---------- avisos ----------
// Um aviso por (usuário, tipo, ref): repetir o mesmo evento não duplica.
function notify(c, userId, kind, ref, title, body, link) {
  if (!userId) return;
  c.env.db.ctx.storage.sql.exec('INSERT OR IGNORE INTO notifications (user_id, kind, ref, title, body, link) VALUES (?,?,?,?,?,?)', userId, kind, String(ref), title, body || null, link || null);
}
const brDate = (d) => d.split('-').reverse().slice(0, 2).join('/');
const whenOf = (l) => `${brDate(l.date)}, ${l.start_time}–${l.end_time}`;

// Lembretes de 24h e 2h e documentos a vencer são criados quando a pessoa abre os avisos.
function dueReminders(c, u) {
  const rows = u.role === 'pro'
    ? all(c, "SELECT m.id, l.* FROM matches m JOIN listings l ON l.id = m.listing_id WHERE m.pro_id = ? AND m.status = 'confirmado'", u.id)
    : all(c, "SELECT m.id, l.* FROM matches m JOIN listings l ON l.id = m.listing_id WHERE l.space_id = ? AND m.status = 'confirmado'", u.id);
  const now = Date.now() - 3 * 3600 * 1000;
  for (const r of rows) {
    const [start] = span(r);
    const hours = (new Date(start + ':00Z').getTime() - now) / 3600000;
    const what = r.kind === 'plantao' ? 'Plantão' : 'Reserva de sala';
    if (hours > 0 && hours <= 2) notify(c, u.id, 'lembrete2h', r.id, `${what} começa em menos de 2 horas`, `${r.title} · ${whenOf(r)}`, `/matches/${r.id}`);
    else if (hours > 0 && hours <= 24) notify(c, u.id, 'lembrete24h', r.id, `${what} nas próximas 24 horas`, `${r.title} · ${whenOf(r)}`, `/matches/${r.id}`);
  }
  for (const d of all(c, "SELECT id, type, valid_until FROM documents WHERE user_id = ? AND valid_until IS NOT NULL AND valid_until <= date(?, '+30 day')", u.id, today())) {
    const expired = d.valid_until < today();
    notify(c, u.id, expired ? 'doc_vencido' : 'doc_vencendo', d.id, expired ? `Documento vencido: ${docLabel(d.type)}` : `Documento perto de vencer: ${docLabel(d.type)}`, `Validade: ${brDate(d.valid_until)}/${d.valid_until.slice(0, 4)}`, '/documentos');
  }
}

app.get('/api/notifications', need(), (c) => {
  const u = c.get('user');
  dueReminders(c, u);
  const items = all(c, 'SELECT id, kind, title, body, link, created_at, read_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 60', u.id);
  return c.json({ items, unread: items.filter((n) => !n.read_at).length });
});
app.get('/api/notifications/count', need(), (c) => c.json({ unread: one(c, 'SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL', c.get('user').id).n }));
app.post('/api/notifications/read', need(), (c) => {
  run(c, "UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND read_at IS NULL", c.get('user').id);
  return c.json({ ok: true });
});

// ---------- documentos ----------
const DOC_TYPES = {
  registro: 'Carteira do conselho', rqe: 'RQE (título de especialista)', diploma: 'Diploma', certidao: 'Certidão de regularidade',
  curso: 'Curso (ACLS, PALS, ATLS…)', cnpj: 'CNPJ', pix: 'Chave PIX', alvara: 'Alvará de funcionamento', vigilancia: 'Licença da Vigilância Sanitária', outro: 'Outro',
};
const docLabel = (t) => DOC_TYPES[t] || 'Documento';
const docOut = (d) => ({ id: d.id, type: d.type, label: docLabel(d.type), number: d.number, valid_until: d.valid_until, file_name: d.file_name, has_file: !!d.has_file,
  status: !d.valid_until ? 'ok' : d.valid_until < today() ? 'vencido' : d.valid_until <= new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10) ? 'vencendo' : 'ok' });
const docsOf = (c, userId) => all(c, 'SELECT id, type, number, valid_until, file_name, data IS NOT NULL AS has_file FROM documents WHERE user_id = ? ORDER BY id', userId).map(docOut);

app.get('/api/me/documents', need(), (c) => c.json({ items: docsOf(c, c.get('user').id), types: DOC_TYPES }));
app.post('/api/me/documents', need(), async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  if (!DOC_TYPES[b.type]) return err(c, 400, 'Escolha o tipo de documento.');
  const data = b.data ? String(b.data) : null;
  if (data && !/^data:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(data)) return err(c, 400, 'Envie uma imagem ou um PDF.');
  if (data && data.length > 1400000) return err(c, 400, 'Arquivo muito grande (máximo de cerca de 1 MB).');
  if (!data && !String(b.number || '').trim()) return err(c, 400, 'Informe o número ou anexe o arquivo.');
  if (b.valid_until && !/^\d{4}-\d{2}-\d{2}$/.test(b.valid_until)) return err(c, 400, 'Data de validade inválida.');
  if (one(c, 'SELECT COUNT(*) AS n FROM documents WHERE user_id = ?', u.id).n >= 20) return err(c, 400, 'Limite de 20 documentos.');
  run(c, 'INSERT INTO documents (user_id, type, number, valid_until, file_name, data) VALUES (?,?,?,?,?,?)', u.id, b.type, String(b.number || '').trim().slice(0, 80) || null, b.valid_until || null, String(b.file_name || '').slice(0, 120) || null, data);
  return c.json({ items: docsOf(c, u.id) });
});
app.delete('/api/me/documents/:id', need(), (c) => {
  run(c, 'DELETE FROM documents WHERE id = ? AND user_id = ?', Number(c.req.param('id')), c.get('user').id);
  return c.json({ items: docsOf(c, c.get('user').id) });
});
// O arquivo só abre para o dono, o admin ou quem tem um combinado ativo com a pessoa.
const sharesMatch = (c, a, b) => !!one(c, "SELECT m.id FROM matches m JOIN listings l ON l.id = m.listing_id WHERE m.status <> 'cancelado' AND ((m.pro_id = ? AND l.space_id = ?) OR (m.pro_id = ? AND l.space_id = ?))", a, b, b, a);
app.get('/api/documents/:id/file', need(), (c) => {
  const u = c.get('user');
  const d = one(c, 'SELECT user_id, type, file_name, data FROM documents WHERE id = ?', Number(c.req.param('id')));
  if (!d || !d.data) return err(c, 404, 'Arquivo não encontrado.');
  if (u.role !== 'admin' && d.user_id !== u.id && !sharesMatch(c, u.id, d.user_id)) return err(c, 403, 'Documentos ficam disponíveis depois do match.');
  return c.json({ data: d.data, file_name: d.file_name || docLabel(d.type) });
});

// ---------- salas do espaço ----------
const roomOut = (c, r) => r && ({
  id: r.id, name: r.name, area_m2: r.area_m2, equipment: parseJSON(r.equipment), professions: parseJSON(r.professions), activities: r.activities, rules: r.rules,
  price: r.price, price_unit: r.price_unit, instant: !!r.instant,
  photos: all(c, 'SELECT id, substr(data, 1, 80) AS data FROM space_photos WHERE room_id = ? ORDER BY id', r.id).map((p) => ({ id: p.id, url: photoUrl(p) })),
});
const roomsOf = (c, spaceId) => all(c, 'SELECT * FROM rooms WHERE space_id = ? ORDER BY id', spaceId).map((r) => roomOut(c, r));
const roomBody = (b) => [String(b.name || '').trim().slice(0, 80), b.area_m2 ? Number(b.area_m2) : null, JSON.stringify(b.equipment || []), JSON.stringify(b.professions || []),
  String(b.activities || '').slice(0, 400) || null, String(b.rules || '').slice(0, 800) || null, b.price ? Number(b.price) : null, ['hora', 'turno', 'diaria'].includes(b.price_unit) ? b.price_unit : 'turno', b.instant ? 1 : 0];

app.get('/api/my/rooms', need('space'), (c) => c.json({ items: roomsOf(c, c.get('user').id) }));
app.post('/api/my/rooms', need('space'), async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  if (!String(b.name || '').trim()) return err(c, 400, 'Dê um nome para a sala.');
  const id = run(c, 'INSERT INTO rooms (space_id, name, area_m2, equipment, professions, activities, rules, price, price_unit, instant) VALUES (?,?,?,?,?,?,?,?,?,?)', u.id, ...roomBody(b));
  return c.json({ id, items: roomsOf(c, u.id) });
});
app.put('/api/my/rooms/:id', need('space'), async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  if (!String(b.name || '').trim()) return err(c, 400, 'Dê um nome para a sala.');
  run(c, 'UPDATE rooms SET name=?, area_m2=?, equipment=?, professions=?, activities=?, rules=?, price=?, price_unit=?, instant=? WHERE id=? AND space_id=?', ...roomBody(b), Number(c.req.param('id')), u.id);
  return c.json({ items: roomsOf(c, u.id) });
});
app.delete('/api/my/rooms/:id', need('space'), (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  if (!one(c, 'SELECT id FROM rooms WHERE id=? AND space_id=?', id, u.id)) return err(c, 404, 'Sala não encontrada.');
  run(c, 'UPDATE space_photos SET room_id = NULL WHERE room_id = ?', id);
  run(c, 'UPDATE listings SET room_id = NULL WHERE room_id = ?', id);
  run(c, 'DELETE FROM rooms WHERE id = ?', id);
  return c.json({ items: roomsOf(c, u.id) });
});

// Sala cadastrada entra na vaga, e as fotos dela vêm antes das fotos gerais do espaço.
function attachRoom(c, out, l) {
  if (!l.room_id) return out;
  const r = roomOut(c, one(c, 'SELECT * FROM rooms WHERE id=?', l.room_id));
  if (!r) return out;
  out.room = r;
  if (out.space && r.photos.length) out.space = { ...out.space, photos: [...r.photos.map((p) => p.url), ...out.space.photos.filter((x) => !r.photos.some((p) => p.url === x))] };
  return out;
}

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
// Alerta de regra: aceitar este plantão emendaria mais de 24 horas seguidas de trabalho.
function longRun(c, proId, l) {
  if (l.kind !== 'plantao') return null;
  const toMs = (x) => new Date(x + ':00Z').getTime();
  let [start, end] = span(l).map(toMs);
  const others = all(c, `SELECT l.date, l.start_time, l.end_time FROM matches m JOIN listings l ON l.id = m.listing_id
    WHERE m.pro_id = ? AND m.status = 'confirmado' AND l.kind = 'plantao' AND l.id <> ? AND l.date BETWEEN date(?, '-2 day') AND date(?, '+2 day')`, proId, l.id, l.date, l.date).map((o) => span(o).map(toMs));
  let changed = true;
  while (changed) {
    changed = false;
    for (const [s2, e2] of others) {
      // Emenda quando o intervalo entre um e outro é menor que 1 hora.
      if (s2 < end + 3600000 && e2 > start - 3600000 && (s2 < start || e2 > end)) { start = Math.min(start, s2); end = Math.max(end, e2); changed = true; }
    }
  }
  const hours = Math.round((end - start) / 3600000);
  return hours > 24 ? `Com seus outros plantões, seriam ${hours} horas seguidas. A recomendação é não passar de 24 horas sem descanso.` : null;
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
  const favSet = new Set(all(c, 'SELECT space_id FROM favorites WHERE pro_id = ?', u.id).map((f) => f.space_id));
  let hiddenByProfile = 0;
  for (const l of rows) {
    const d = distanceKm(p.lat, p.lng, l.s_lat, l.s_lng);
    if (d === null || d > p.radius_km) continue;
    // Oferta prioritária: nas primeiras 2 horas, só a equipe fixa do espaço vê a vaga.
    const fav = favSet.has(l.space_id);
    if (!fav && parseJSON(l.details, {}).team_first && Date.now() - new Date(l.created_at.replace(' ', 'T') + 'Z').getTime() < 2 * 3600 * 1000) continue;
    // Fora da especialidade, dos dias ou dos turnos do perfil só aparece se o espaço já curtiu.
    if (l.space_vote !== 'like' && mismatch(l, p)) { hiddenByProfile++; continue; }
    const out = listingOut(l, feePct);
    const clash = conflictFor(c, u.id, l);
    out.conflict = clash ? conflictMsg(clash) : null;
    out.from_team = fav;
    out.long_shift = longRun(c, u.id, l);
    out.below_min = kind === 'plantao' && out.net < p.min_rate;
    if (out.below_min && !showAll) continue;
    out.distance_km = Math.round(d * 10) / 10;
    out.space_interested = l.space_vote === 'like';
    out.space = publicSpace(c, spaceRow(c, l.space_id));
    attachRoom(c, out, l);
    items.push(out);
  }
  items.sort((a, b) => (b.urgent - a.urgent) || (b.from_team - a.from_team) || (b.space_interested - a.space_interested) || (a.distance_km - b.distance_km));
  const hidden = kind === 'plantao' && !showAll
    ? rows.filter((l) => {
        const d = distanceKm(p.lat, p.lng, l.s_lat, l.s_lng);
        return d !== null && d <= p.radius_km && netFor(l.price, feePct) < p.min_rate;
      }).length
    : 0;
  return c.json({ items, hidden_below_min: hidden, hidden_by_profile: hiddenByProfile, min_rate: p.min_rate, radius_km: p.radius_km, verified: !!p.verified });
});

// Confirma um combinado: trava o valor, fecha a vaga e encerra as outras conversas da mesma vaga.
function confirmMatch(c, m, l, byUserId, auto) {
  run(c, "UPDATE matches SET status='confirmado', confirmed_at=datetime('now') WHERE id=?", m.id);
  for (const o of all(c, "SELECT id, pro_id FROM matches WHERE listing_id=? AND id<>? AND status='match'", m.listing_id, m.id)) {
    run(c, "UPDATE matches SET status='cancelado' WHERE id=?", o.id);
    run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', o.id, l.space_id, l.kind === 'plantao' ? 'Esta vaga foi preenchida por outro profissional.' : 'Este horário foi reservado por outro profissional.');
    notify(c, o.pro_id, 'preenchida', o.id, l.kind === 'plantao' ? 'Vaga preenchida por outra pessoa' : 'Horário reservado por outra pessoa', l.title, `/matches/${o.id}`);
  }
  run(c, "UPDATE listings SET status='preenchida' WHERE id=?", m.listing_id);
  const what = l.kind === 'plantao' ? 'Plantão confirmado' : 'Reserva confirmada';
  run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m.id, byUserId,
    `${what}${auto ? ' automaticamente' : ''} para ${l.date.split('-').reverse().join('/')}, das ${l.start_time} às ${l.end_time}. Valor travado.`);
  notify(c, m.pro_id, 'confirmado', m.id, what, `${l.title} · ${whenOf(l)}`, `/matches/${m.id}`);
  notify(c, l.space_id, 'confirmado', m.id, what, `${l.title} · ${whenOf(l)}`, `/matches/${m.id}`);
}

function maybeMatch(c, listingId, proId) {
  const pro = one(c, "SELECT * FROM likes WHERE listing_id=? AND pro_id=? AND side='pro' AND value='like'", listingId, proId);
  const sp = one(c, "SELECT * FROM likes WHERE listing_id=? AND pro_id=? AND side='space' AND value='like'", listingId, proId);
  if (!pro || !sp) return null;
  const existing = one(c, 'SELECT id FROM matches WHERE listing_id=? AND pro_id=?', listingId, proId);
  if (existing) return existing.id;
  const l = one(c, 'SELECT * FROM listings WHERE id=?', listingId);
  const price = l.kind === 'plantao' && pro.counter_offer ? pro.counter_offer : l.price;
  const id = run(c, 'INSERT INTO matches (listing_id, pro_id, agreed_price, fee_pct) VALUES (?,?,?,?)', listingId, proId, price, fee(c));
  const isSala = l.kind === 'sala';
  notify(c, proId, 'match', id, isSala ? 'Pedido de reserva enviado' : 'Deu match!', `${l.title} · ${whenOf(l)}`, `/matches/${id}`);
  notify(c, l.space_id, 'match', id, isSala ? 'Novo pedido de reserva' : 'Deu match!', `${l.title} · ${whenOf(l)}`, `/matches/${id}`);
  return id;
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
  let matchId = null;
  let instant = false;
  if (value === 'like' && l.kind === 'sala') {
    // Sala não tem "match": o interesse já é um pedido de reserva que o locador aprova.
    const clash = conflictFor(c, u.id, l);
    if (clash) return err(c, 409, conflictMsg(clash));
    if (!b.accept_terms) return err(c, 400, 'Aceite o termo de cessão de uso e as regras da sala para pedir a reserva.');
    run(c, "INSERT OR REPLACE INTO likes (listing_id, pro_id, side, value) VALUES (?,?,'space','like')", id, u.id);
    matchId = maybeMatch(c, id, u.id);
    run(c, "UPDATE matches SET terms_accepted_at = datetime('now') WHERE id = ?", matchId);
    // Reserva instantânea: profissional verificado confirma na hora.
    if (parseJSON(l.details, {}).instant && u.verified) {
      confirmMatch(c, { id: matchId, listing_id: id, pro_id: u.id }, l, l.space_id, true);
      instant = true;
    }
  } else if (value === 'like') {
    matchId = maybeMatch(c, id, u.id);
    if (!matchId) notify(c, l.space_id, 'interesse', `${id}-${u.id}`, 'Novo interessado na sua vaga', `${u.name} · ${l.title}`, `/vagas/${id}`);
  }
  return c.json({ ok: true, match_id: matchId, request: l.kind === 'sala', instant });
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
  attachRoom(c, out, l);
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
  confirmMatch(c, { id: matchId, listing_id: id, pro_id: u.id }, l, l.space_id, true);
  run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', matchId, l.space_id, 'Plantão urgente aceito. Obrigado! Envie aqui qualquer dúvida sobre o acesso.');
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
  return c.json({ items: rows.map((l) => attachRoom(c, { ...listingOut(l, feePct), interested: l.interested, matches: l.matches }, l)) });
});

const DETAIL_KEYS = ['unit', 'team_first', 'shift_type', 'sector', 'team', 'rest', 'meal', 'parking', 'requirements', 'pay_term', 'pay_method', 'price_unit', 'instant', 'cleaning_min'];
function cleanDetails(d) {
  const out = {};
  if (!d || typeof d !== 'object') return out;
  for (const k of DETAIL_KEYS) {
    const v = d[k];
    if (v === undefined || v === null || v === '' || v === false) continue;
    if (Array.isArray(v)) { if (v.length) out[k] = v.map((x) => String(x).slice(0, 60)).slice(0, 12); } else if (typeof v === 'boolean' || typeof v === 'number') out[k] = v;
    else out[k] = String(v).slice(0, 200);
  }
  return out;
}

// Quem recebe o aviso de vaga nova: profissão, perfil, raio e valor mínimo batendo.
function notifyNewListing(c, l) {
  const s = spaceRow(c, l.space_id);
  const net = netFor(l.price, fee(c));
  const pros = all(c, "SELECT u.id, u.verified, p.* FROM users u JOIN professionals p ON p.user_id = u.id WHERE u.role = 'pro' AND p.lat IS NOT NULL AND (? IS NULL OR p.profession = ?)", l.profession, l.profession);
  let n = 0;
  const favs = new Set(all(c, 'SELECT pro_id FROM favorites WHERE space_id = ?', l.space_id).map((f) => f.pro_id));
  const teamFirst = !!parseJSON(l.details, {}).team_first;
  for (const p of pros) {
    const d = distanceKm(s.lat, s.lng, p.lat, p.lng);
    if (d === null || (d > p.radius_km && !favs.has(p.id))) continue;
    if (l.kind === 'plantao' && (net < p.min_rate || mismatch(l, p))) continue;
    if (teamFirst && !favs.has(p.id)) continue;
    if (favs.has(p.id)) notify(c, p.id, 'favorito', l.id, `${s.name} ofereceu uma vaga primeiro para você`, `${l.title} · ${whenOf(l)}`, `/v/${l.id}`);
    else if (l.urgent) notify(c, p.id, 'urgente', l.id, 'Plantão urgente perto de você', `${l.title} · ${whenOf(l)} · você recebe R$ ${net.toLocaleString('pt-BR')}`, `/v/${l.id}`);
    else notify(c, p.id, 'vaga_nova', l.id, l.kind === 'plantao' ? 'Novo plantão no seu perfil' : 'Nova sala disponível perto de você', `${l.title} · ${whenOf(l)}`, `/v/${l.id}`);
    n++;
  }
  return n;
}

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
  // Várias datas de uma vez (escala do mês, turno fixo semanal): uma vaga por data, ligadas pela série.
  const dates = [...new Set(Array.isArray(b.dates) && b.dates.length ? b.dates : [b.date])].sort().slice(0, 62);
  for (const date of dates) {
    const e = validListing({ ...b, date });
    if (e) return err(c, 400, e);
  }
  if (photosOf(c, u.id).length === 0) return err(c, 400, 'Adicione pelo menos uma foto do local de trabalho no seu perfil antes de publicar.');
  const room = b.kind === 'sala' && b.room_id ? one(c, 'SELECT * FROM rooms WHERE id=? AND space_id=?', Number(b.room_id), u.id) : null;
  const details = cleanDetails(b.details);
  const series = dates.length > 1 ? randomHex(8) : null;
  const ids = [];
  let notified = 0;
  for (const date of dates) {
    const id = run(c,
      `INSERT INTO listings (space_id, kind, title, profession, specialty, date, start_time, end_time, patients, price, urgent, description, details, room_id, series_id)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      u.id, b.kind, b.title.trim(), b.profession || null, b.specialty || null, date, b.start_time, b.end_time,
      b.patients ? Number(b.patients) : null, Number(b.price), b.kind === 'plantao' && b.urgent ? 1 : 0, b.description || null, JSON.stringify(details), room?.id || null, series);
    ids.push(id);
    // Em série, avisa só pela primeira data para não lotar a central de avisos.
    if (ids.length === 1) notified = notifyNewListing(c, one(c, 'SELECT * FROM listings WHERE id=?', id));
  }
  return c.json({ id: ids[0], ids, notified });
});

app.put('/api/listings/:id', need('space'), async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const l = one(c, 'SELECT * FROM listings WHERE id=? AND space_id=?', id, u.id);
  if (!l) return err(c, 404, 'Vaga não encontrada.');
  const b = await c.req.json();
  const e = validListing({ ...b, kind: l.kind });
  if (e) return err(c, 400, e);
  const room = l.kind === 'sala' && b.room_id ? one(c, 'SELECT id FROM rooms WHERE id=? AND space_id=?', Number(b.room_id), u.id) : null;
  run(c, `UPDATE listings SET title=?, profession=?, specialty=?, date=?, start_time=?, end_time=?, patients=?, price=?, urgent=?, description=?, details=?, room_id=? WHERE id=?`,
    b.title.trim(), b.profession || null, b.specialty || null, b.date, b.start_time, b.end_time, b.patients ? Number(b.patients) : null,
    Number(b.price), l.kind === 'plantao' && b.urgent ? 1 : 0, b.description || null, JSON.stringify(cleanDetails(b.details)), room?.id || null, id);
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
  for (const m of all(c, "SELECT id, pro_id FROM matches WHERE listing_id=? AND status IN ('match','confirmado')", id)) {
    run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m.id, u.id, `${l.kind === 'plantao' ? 'Esta vaga foi cancelada' : 'Este horário foi cancelado'} pelo espaço. Motivo: ${reason}`);
    notify(c, m.pro_id, 'cancelado', m.id, l.kind === 'plantao' ? 'Vaga cancelada pelo espaço' : 'Horário cancelado pelo espaço', `${l.title} · Motivo: ${reason}`, `/matches/${m.id}`);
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
  attachRoom(c, out, l);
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
  const favs = new Set(all(c, 'SELECT pro_id FROM favorites WHERE space_id = ?', u.id).map((f) => f.pro_id));
  const worked = new Set(all(c, "SELECT DISTINCT m.pro_id FROM matches m JOIN listings x ON x.id = m.listing_id WHERE x.space_id = ? AND m.status = 'concluido'", u.id).map((f) => f.pro_id));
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
    items.push({ ...publicPro(c, p, { distance: d }), pro_interested: liked, counter_offer: p.counter_offer, conflict: clash ? 'Já tem compromisso confirmado neste horário.' : null, favorite: favs.has(p.id), worked_here: worked.has(p.id) });
  }
  items.sort((a, b) => (b.pro_interested - a.pro_interested) || (b.favorite - a.favorite) || (a.distance_km - b.distance_km));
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
  const out = publicPro(c, p, { withContact: matched, distance });
  if (u.role === 'space') {
    out.favorite = !!one(c, 'SELECT 1 AS x FROM favorites WHERE space_id=? AND pro_id=?', u.id, id);
    out.history = one(c, "SELECT COUNT(*) AS done, SUM(m.no_show) AS no_show FROM matches m JOIN listings l ON l.id=m.listing_id WHERE m.pro_id=? AND l.space_id=? AND (m.status='concluido' OR m.no_show=1)", id, u.id);
  }
  out.stats = one(c, "SELECT SUM(status='concluido') AS done, SUM(no_show) AS no_show, SUM(status='cancelado' AND cancelled_by = pro_id AND confirmed_at IS NOT NULL) AS cancelled FROM matches WHERE pro_id=?", id);
  return c.json(out);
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
    checkin_at: m.checkin_at || null, checkout_at: m.checkout_at || null, no_show: !!m.no_show, terms_accepted_at: m.terms_accepted_at || null,
    cancel_reason: m.cancel_reason || null,
    handoff: handoffOut(c, one(c, "SELECT * FROM handoffs WHERE match_id = ? AND status IN ('aberto','aceito') ORDER BY id DESC LIMIT 1", m.id)),
    my_criteria: parseJSON(one(c, 'SELECT criteria FROM ratings WHERE match_id=? AND from_user=?', m.id, viewer.id)?.criteria, {}),
    // Pagamento simulado: quem paga (clínica no plantão, profissional na sala) faz o PIX, a plataforma retém e repassa após a conclusão.
    payment: {
      payer: l.kind === 'plantao' ? 'space' : 'pro',
      status: m.released_at ? 'repassado' : m.paid_at ? 'retido' : ['confirmado', 'concluido'].includes(m.status) ? (hasEnded(l) ? 'atrasado' : 'pendente') : 'nenhum',
      paid_at: m.paid_at || null, released_at: m.released_at || null,
    },
    listing: attachRoom(c, listingOut(l, feePct), l),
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
  const me = c.get('user');
  const id = run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m.id, me.id, body);
  // Um aviso por conversa enquanto o anterior não foi lido.
  const to = me.id === m.pro_id ? m.space_id : m.pro_id;
  if (!one(c, "SELECT id FROM notifications WHERE user_id=? AND kind='mensagem' AND link=? AND read_at IS NULL", to, `/matches/${m.id}`)) notify(c, to, 'mensagem', id, `Nova mensagem de ${me.name}`, body.slice(0, 120), `/matches/${m.id}`);
  return c.json({ id });
});

app.post('/api/matches/:id/confirm', need('space'), (c) => {
  const m = matchFor(c, Number(c.req.param('id')));
  if (!m) return err(c, 404, 'Match não encontrado.');
  if (m.status !== 'match') return err(c, 400, 'Este match não pode ser confirmado.');
  const l = one(c, 'SELECT * FROM listings WHERE id=?', m.listing_id);
  if (l.status !== 'aberta') return err(c, 409, 'A vaga já foi preenchida ou cancelada.');
  if (conflictFor(c, m.pro_id, l, m.id)) return err(c, 409, 'Este profissional já tem outro compromisso confirmado neste horário.');
  confirmMatch(c, m, l, c.get('user').id, false);
  return c.json({ ok: true });
});

app.post('/api/matches/:id/complete', need(), (c) => {
  const m = matchFor(c, Number(c.req.param('id')));
  if (!m) return err(c, 404, 'Match não encontrado.');
  if (m.status !== 'confirmado') return err(c, 400, 'Só é possível concluir depois de confirmado.');
  const l = one(c, 'SELECT * FROM listings WHERE id=?', m.listing_id);
  if (!hasEnded(l)) return err(c, 400, `Só dá para concluir depois do fim do ${l.kind === 'plantao' ? 'plantão' : 'horário reservado'}.`);
  run(c, "UPDATE matches SET status='concluido', released_at = CASE WHEN paid_at IS NOT NULL THEN datetime('now') ELSE NULL END WHERE id=?", m.id);
  const receiver = l.kind === 'plantao' ? m.pro_id : m.space_id;
  if (m.paid_at) notify(c, receiver, 'repasse', m.id, 'Pagamento liberado', `${l.title}: o valor retido foi repassado para você (simulação).`, `/matches/${m.id}`);
  return c.json({ ok: true });
});

// PIX simulado: registra o pagamento de quem paga; o valor fica retido até a conclusão.
app.post('/api/matches/:id/pay', need(), (c) => {
  const u = c.get('user');
  const m = matchFor(c, Number(c.req.param('id')));
  if (!m) return err(c, 404, 'Match não encontrado.');
  if (!['confirmado', 'concluido'].includes(m.status)) return err(c, 400, 'O pagamento abre depois da confirmação.');
  if (m.paid_at) return err(c, 400, 'Este pagamento já foi feito.');
  const l = one(c, 'SELECT * FROM listings WHERE id=?', m.listing_id);
  const payer = l.kind === 'plantao' ? m.space_id : m.pro_id;
  if (u.id !== payer) return err(c, 403, 'O pagamento é feito pela outra parte.');
  const done = m.status === 'concluido';
  run(c, `UPDATE matches SET paid_at = datetime('now')${done ? ", released_at = datetime('now')" : ''} WHERE id=?`, m.id);
  run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m.id, u.id, done ? 'Pagamento feito por PIX e repassado.' : 'Pagamento feito por PIX. O valor fica retido na plataforma até a conclusão.');
  notify(c, u.id === m.pro_id ? m.space_id : m.pro_id, 'pago', m.id, 'Pagamento recebido pela plataforma', `${l.title}: ${done ? 'valor repassado' : 'valor retido até a conclusão'} (simulação).`, `/matches/${m.id}`);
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
  run(c, "UPDATE matches SET status='cancelado', cancel_reason=?, cancelled_by=? WHERE id=?", reason, u.id, m.id);
  notify(c, u.id === m.pro_id ? m.space_id : m.pro_id, 'cancelado', m.id, `${u.name} cancelou ${what}`, `${l.title} · Motivo: ${reason}`, `/matches/${m.id}`);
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
  if (b.criteria && typeof b.criteria === 'object') {
    const crit = {};
    for (const [k, v] of Object.entries(b.criteria).slice(0, 6)) crit[String(k).slice(0, 30)] = Math.max(1, Math.min(5, Number(v) || 0));
    run(c, 'UPDATE ratings SET criteria = ? WHERE match_id = ? AND from_user = ?', JSON.stringify(crit), m.id, u.id);
  }
  return c.json({ ok: true });
});

// ---------- check-in, check-out e não comparecimento ----------
app.post('/api/matches/:id/checkin', need('pro'), async (c) => {
  const u = c.get('user');
  const m = matchFor(c, Number(c.req.param('id')));
  if (!m || m.pro_id !== u.id) return err(c, 404, 'Match não encontrado.');
  if (m.status !== 'confirmado') return err(c, 400, 'O check-in vale para combinados confirmados.');
  if (m.checkin_at) return err(c, 400, 'Check-in já feito.');
  const l = one(c, 'SELECT * FROM listings WHERE id=?', m.listing_id);
  const now = nowBR();
  const [start, end] = span(l);
  const early = new Date(new Date(start + ':00Z').getTime() - 3600000).toISOString().slice(0, 16);
  // Contas de demonstração testam o fluxo sem estar no local nem na hora.
  if (now < early && !u.is_demo) return err(c, 400, 'O check-in abre 1 hora antes do início.');
  if (now > end) return err(c, 400, 'Este horário já terminou.');
  const b = await c.req.json().catch(() => ({}));
  const s = spaceRow(c, l.space_id);
  const d = distanceKm(Number(b.lat), Number(b.lng), s.lat, s.lng);
  if (!u.is_demo && (typeof b.lat !== 'number' || typeof b.lng !== 'number' || d === null)) return err(c, 400, 'Ative a localização para fazer o check-in.');
  if (!u.is_demo && d > 0.5) return err(c, 400, `Você está a ${d < 10 ? d.toFixed(1).replace('.', ',') : Math.round(d)} km do local. O check-in só funciona a até 500 m.`);
  run(c, "UPDATE matches SET checkin_at = datetime('now') WHERE id=?", m.id);
  // Quem chegou ao local não repassa mais o plantão.
  run(c, "UPDATE handoffs SET status='cancelado' WHERE match_id=? AND status IN ('aberto','aceito')", m.id);
  run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m.id, u.id, 'Check-in feito: cheguei ao local.');
  notify(c, l.space_id, 'checkin', m.id, `${u.name} chegou`, `${l.title} · check-in pelo app`, `/matches/${m.id}`);
  return c.json({ ok: true });
});

app.post('/api/matches/:id/checkout', need('pro'), async (c) => {
  const u = c.get('user');
  const m = matchFor(c, Number(c.req.param('id')));
  if (!m || m.pro_id !== u.id) return err(c, 404, 'Match não encontrado.');
  if (!m.checkin_at) return err(c, 400, 'Faça o check-in antes.');
  if (m.checkout_at) return err(c, 400, 'Check-out já feito.');
  const b = await c.req.json().catch(() => ({}));
  const l = one(c, 'SELECT * FROM listings WHERE id=?', m.listing_id);
  const list = (Array.isArray(b.checklist) ? b.checklist : []).map((x) => String(x).slice(0, 80)).slice(0, 10);
  run(c, "UPDATE matches SET checkout_at = datetime('now') WHERE id=?", m.id);
  run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m.id, u.id, `Check-out feito.${list.length ? ` Passagem conferida: ${list.join('; ')}.` : ''}${b.note ? ` Observações: ${String(b.note).slice(0, 400)}` : ''}`);
  notify(c, l.space_id, 'checkin', `out-${m.id}`, `${u.name} fez o check-out`, l.title, `/matches/${m.id}`);
  return c.json({ ok: true });
});

app.post('/api/matches/:id/no-show', need('space'), (c) => {
  const u = c.get('user');
  const m = matchFor(c, Number(c.req.param('id')));
  if (!m) return err(c, 404, 'Match não encontrado.');
  if (m.status !== 'confirmado') return err(c, 400, 'Só vale para combinados confirmados.');
  if (m.checkin_at) return err(c, 400, 'O profissional já fez check-in.');
  const l = one(c, 'SELECT * FROM listings WHERE id=?', m.listing_id);
  const late = new Date(new Date(span(l)[0] + ':00Z').getTime() + 15 * 60000).toISOString().slice(0, 16);
  if (nowBR() < late && !u.is_demo) return err(c, 400, 'Disponível 15 minutos depois do horário de início.');
  run(c, "UPDATE matches SET status='cancelado', no_show=1, cancel_reason='Não compareceu', cancelled_by=? WHERE id=?", u.id, m.id);
  run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m.id, u.id, 'Registrado como não comparecimento. A vaga foi reaberta.');
  notify(c, m.pro_id, 'nao_compareceu', m.id, 'Você foi marcado como ausente', `${l.title} · isso aparece no seu histórico`, `/matches/${m.id}`);
  let reopened = false;
  if (!hasEnded(l)) {
    run(c, "UPDATE listings SET status='aberta', urgent=? WHERE id=?", l.kind === 'plantao' ? 1 : l.urgent, l.id);
    run(c, "DELETE FROM likes WHERE listing_id=? AND pro_id=?", l.id, m.pro_id);
    run(c, "INSERT INTO likes (listing_id, pro_id, side, value) VALUES (?,?,'pro','pass')", l.id, m.pro_id);
    c.env.db.ctx.storage.sql.exec("DELETE FROM notifications WHERE kind IN ('urgente','vaga_nova','favorito') AND ref = ?", String(l.id));
    notifyNewListing(c, one(c, 'SELECT * FROM listings WHERE id=?', l.id));
    reopened = true;
  }
  return c.json({ ok: true, reopened });
});

// ---------- equipe fixa (favoritos) ----------
app.get('/api/my/team', need('space'), (c) => {
  const u = c.get('user');
  const s = spaceRow(c, u.id);
  const items = all(c, 'SELECT pro_id FROM favorites WHERE space_id = ? ORDER BY created_at DESC', u.id).map((f) => {
    const p = proRow(c, f.pro_id);
    if (!p) return null;
    const h = one(c, "SELECT COUNT(*) AS done FROM matches m JOIN listings l ON l.id=m.listing_id WHERE m.pro_id=? AND l.space_id=? AND m.status='concluido'", p.id, u.id);
    return { ...publicPro(c, p, { distance: distanceKm(s.lat, s.lng, p.lat, p.lng) }), done_here: h.done };
  }).filter(Boolean);
  const members = all(c, 'SELECT id, name, email, created_at FROM users WHERE parent_id = ? ORDER BY id', u.id);
  return c.json({ items, members });
});
app.post('/api/pros/:id/favorite', need('space'), async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const b = await c.req.json().catch(() => ({}));
  if (!proRow(c, id)) return err(c, 404, 'Profissional não encontrado.');
  if (b.favorite === false) run(c, 'DELETE FROM favorites WHERE space_id=? AND pro_id=?', u.id, id);
  else {
    run(c, 'INSERT OR IGNORE INTO favorites (space_id, pro_id) VALUES (?,?)', u.id, id);
    notify(c, id, 'favorito', `fav-${u.id}`, `${u.name} adicionou você à equipe fixa`, 'Você passa a receber as vagas deste espaço antes dos outros profissionais.', '/explorar');
  }
  return c.json({ ok: true, favorite: b.favorite !== false });
});

// Gestores: outros logins que operam o mesmo espaço.
app.post('/api/my/members', need('space'), async (c) => {
  const u = c.get('user');
  if (u.member) return err(c, 403, 'Só o titular da conta convida gestores.');
  const b = await c.req.json();
  const email = String(b.email || '').trim().toLowerCase();
  if (!email.includes('@')) return err(c, 400, 'Informe um e-mail válido.');
  if (String(b.password || '').length < 6) return err(c, 400, 'A senha provisória precisa ter pelo menos 6 caracteres.');
  if (!String(b.name || '').trim()) return err(c, 400, 'Informe o nome do gestor.');
  if (one(c, 'SELECT id FROM users WHERE email = ?', email)) return err(c, 409, 'Já existe uma conta com este e-mail.');
  const salt = randomHex(8);
  run(c, "INSERT INTO users (email, pass_hash, salt, role, name, verified, is_demo, parent_id) VALUES (?,?,?,'space',?,1,?,?)", email, await hashPassword(b.password, salt), salt, b.name.trim().slice(0, 80), u.is_demo ? 1 : 0, u.id);
  return c.json({ ok: true });
});
app.delete('/api/my/members/:id', need('space'), (c) => {
  const u = c.get('user');
  if (u.member) return err(c, 403, 'Só o titular da conta remove gestores.');
  const id = Number(c.req.param('id'));
  run(c, 'DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE id = ? AND parent_id = ?)', id, u.id);
  run(c, 'DELETE FROM users WHERE id = ? AND parent_id = ?', id, u.id);
  return c.json({ ok: true });
});

// ---------- repasse de plantão para um colega ----------
function handoffOut(c, h) {
  if (!h) return null;
  const to = h.to_pro ? proRow(c, h.to_pro) : null;
  return { id: h.id, status: h.status, note: h.note, from_pro: h.from_pro, to: to ? { id: to.id, name: to.name, verified: !!to.verified, council: to.council, reg_number: to.reg_number, reg_uf: to.reg_uf, rating: ratingOf(c, to.id) } : null };
}
// Quem pode cobrir: mesma profissão, verificado, perfil compatível, sem choque de horário.
const canCover = (c, p, l) => p.profession === l.profession && p.verified && !mismatch(l, p) && !conflictFor(c, p.id, l);

app.post('/api/matches/:id/handoff', need('pro'), async (c) => {
  const u = c.get('user');
  const m = matchFor(c, Number(c.req.param('id')));
  if (!m || m.pro_id !== u.id) return err(c, 404, 'Match não encontrado.');
  const l = one(c, 'SELECT * FROM listings WHERE id=?', m.listing_id);
  if (m.status !== 'confirmado' || l.kind !== 'plantao') return err(c, 400, 'Só plantões confirmados podem ser repassados.');
  if (nowBR() >= span(l)[0]) return err(c, 400, 'O plantão já começou.');
  if (one(c, "SELECT id FROM handoffs WHERE match_id=? AND status IN ('aberto','aceito')", m.id)) return err(c, 400, 'Já existe um repasse em andamento.');
  const b = await c.req.json().catch(() => ({}));
  const hid = run(c, 'INSERT INTO handoffs (match_id, from_pro, note) VALUES (?,?,?)', m.id, u.id, String(b.note || '').slice(0, 300) || null);
  const s = spaceRow(c, l.space_id);
  let n = 0;
  for (const p of all(c, "SELECT u.id, u.verified, p.* FROM users u JOIN professionals p ON p.user_id = u.id WHERE u.role='pro' AND u.id <> ? AND p.lat IS NOT NULL", u.id)) {
    const d = distanceKm(s.lat, s.lng, p.lat, p.lng);
    if (d === null || d > p.radius_km || !canCover(c, p, l)) continue;
    notify(c, p.id, 'troca', hid, `${u.name} quer repassar um plantão`, `${l.title} · ${whenOf(l)}`, '/repasses');
    n++;
  }
  run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m.id, u.id, 'Abri um pedido de repasse deste plantão para um colega. Sigo responsável até você aprovar o substituto.');
  notify(c, l.space_id, 'troca', `open-${hid}`, `${u.name} pediu para repassar o plantão`, `${l.title} · você aprova o substituto`, `/matches/${m.id}`);
  return c.json({ ok: true, notified: n });
});

app.get('/api/handoffs', need('pro'), (c) => {
  const u = c.get('user');
  const p = proRow(c, u.id);
  const feePct = fee(c);
  const items = [];
  for (const h of all(c, "SELECT h.*, m.listing_id, m.agreed_price FROM handoffs h JOIN matches m ON m.id = h.match_id WHERE h.status = 'aberto' AND h.from_pro <> ? AND m.status = 'confirmado'", u.id)) {
    const l = one(c, 'SELECT * FROM listings WHERE id=?', h.listing_id);
    if (hasEnded(l) || !canCover(c, p, l)) continue;
    const s = spaceRow(c, l.space_id);
    const d = distanceKm(p.lat, p.lng, s.lat, s.lng);
    if (d === null || d > p.radius_km) continue;
    const out = listingOut({ ...l, price: h.agreed_price }, feePct);
    out.space = publicSpace(c, s);
    out.distance_km = Math.round(d * 10) / 10;
    items.push({ id: h.id, note: h.note, from: proRow(c, h.from_pro)?.name, listing: out });
  }
  return c.json({ items });
});

app.post('/api/handoffs/:id/accept', need('pro'), (c) => {
  const u = c.get('user');
  const h = one(c, "SELECT h.*, m.listing_id FROM handoffs h JOIN matches m ON m.id = h.match_id WHERE h.id = ? AND h.status = 'aberto'", Number(c.req.param('id')));
  if (!h) return err(c, 404, 'Este repasse não está mais disponível.');
  const l = one(c, 'SELECT * FROM listings WHERE id=?', h.listing_id);
  if (!canCover(c, proRow(c, u.id), l)) return err(c, 400, 'Seu perfil ou sua agenda não permitem cobrir este plantão.');
  run(c, "UPDATE handoffs SET status='aceito', to_pro=? WHERE id=?", u.id, h.id);
  run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', h.match_id, h.from_pro, `${u.name} aceitou cobrir este plantão. Falta a aprovação do espaço.`);
  notify(c, l.space_id, 'troca', `acc-${h.id}`, 'Substituto encontrado para o plantão', `${u.name} quer cobrir ${l.title}. Aprove ou recuse.`, `/matches/${h.match_id}`);
  notify(c, h.from_pro, 'troca', `acc-${h.id}`, `${u.name} aceitou cobrir seu plantão`, 'Aguardando a aprovação do espaço.', `/matches/${h.match_id}`);
  return c.json({ ok: true });
});

app.post('/api/handoffs/:id/decide', need(), async (c) => {
  const u = c.get('user');
  const h = one(c, "SELECT h.*, m.listing_id, m.agreed_price, m.fee_pct, m.pro_id FROM handoffs h JOIN matches m ON m.id = h.match_id WHERE h.id = ?", Number(c.req.param('id')));
  if (!h) return err(c, 404, 'Repasse não encontrado.');
  const l = one(c, 'SELECT * FROM listings WHERE id=?', h.listing_id);
  const b = await c.req.json().catch(() => ({}));
  // Quem abriu pode desistir enquanto não foi aprovado.
  if (u.id === h.from_pro && b.cancel && ['aberto', 'aceito'].includes(h.status)) {
    run(c, "UPDATE handoffs SET status='cancelado' WHERE id=?", h.id);
    return c.json({ ok: true });
  }
  if (u.id !== l.space_id) return err(c, 403, 'A decisão é do espaço.');
  if (h.status !== 'aceito') return err(c, 400, 'Ainda não há um substituto para aprovar.');
  if (!b.approve) {
    run(c, "UPDATE handoffs SET status='aberto', to_pro=NULL WHERE id=?", h.id);
    notify(c, h.to_pro, 'troca', `rej-${h.id}`, 'O espaço não aprovou a substituição', l.title, '/repasses');
    return c.json({ ok: true });
  }
  if (conflictFor(c, h.to_pro, l)) return err(c, 409, 'O substituto ficou com choque de horário.');
  // Troca aprovada: o combinado antigo sai sem penalidade e o novo já nasce confirmado, com o mesmo valor.
  run(c, "UPDATE handoffs SET status='aprovado' WHERE id=?", h.id);
  run(c, "UPDATE matches SET status='cancelado', cancel_reason='Repassado a um colega com aprovação do espaço' WHERE id=?", h.match_id);
  run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', h.match_id, u.id, 'Substituição aprovada. Este plantão passou para um colega.');
  run(c, 'DELETE FROM likes WHERE listing_id=? AND pro_id=?', l.id, h.to_pro);
  run(c, "INSERT INTO likes (listing_id, pro_id, side, value) VALUES (?,?,'pro','like'), (?,?,'space','like')", l.id, h.to_pro, l.id, h.to_pro);
  run(c, 'DELETE FROM matches WHERE listing_id=? AND pro_id=?', l.id, h.to_pro);
  const nm = run(c, "INSERT INTO matches (listing_id, pro_id, status, agreed_price, fee_pct, confirmed_at) VALUES (?,?,'confirmado',?,?,datetime('now'))", l.id, h.to_pro, h.agreed_price, h.fee_pct);
  run(c, 'INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', nm, u.id, `Plantão confirmado por substituição para ${whenOf(l)}. Valor travado.`);
  notify(c, h.to_pro, 'confirmado', nm, 'Substituição aprovada: plantão confirmado', `${l.title} · ${whenOf(l)}`, `/matches/${nm}`);
  notify(c, h.from_pro, 'troca', `ok-${h.id}`, 'Repasse aprovado', `${l.title} passou para um colega. Você está liberado.`, `/matches/${h.match_id}`);
  return c.json({ ok: true, match_id: nm });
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
                     p.profession, p.council, p.reg_number, p.reg_uf, s.space_type,
                     (SELECT COUNT(*) FROM documents d WHERE d.user_id = u.id) AS docs
                   FROM users u LEFT JOIN professionals p ON p.user_id=u.id LEFT JOIN spaces s ON s.user_id=u.id
                   WHERE u.role <> 'admin' ORDER BY u.verified ASC, u.id DESC`),
    listings: all(c, `SELECT l.id, l.kind, l.title, l.date, l.price, l.status, l.urgent, u.name AS space_name
                      FROM listings l JOIN users u ON u.id=l.space_id ORDER BY l.id DESC LIMIT 100`).map((l) => ({ ...l, net: netFor(l.price, feePct) })),
  });
});

app.post('/api/admin/users/:id/verify', need('admin'), async (c) => {
  const b = await c.req.json();
  const uid = Number(c.req.param('id'));
  run(c, "UPDATE users SET verified=?, verified_at=CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END WHERE id=?", b.verified ? 1 : 0, b.verified ? 1 : 0, uid);
  notify(c, uid, b.verified ? 'verificado' : 'verificacao_removida', Date.now(), b.verified ? 'Registro verificado' : 'Verificação removida', b.verified ? 'Seu registro no conselho foi conferido. O selo de verificado já aparece no seu perfil.' : 'A verificação do seu registro foi removida. Confira seus dados no perfil.', '/perfil');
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
  for (const t of ['users', 'sessions', 'professionals', 'spaces', 'space_photos', 'rooms', 'documents', 'notifications', 'favorites', 'handoffs', 'listings', 'likes', 'matches', 'messages', 'ratings', 'settings']) {
    c.env.db.ctx.storage.sql.exec(`DELETE FROM ${t}`);
  }
  await seedDemo(c.env.db, center);
  await seedRegion(c.env.db);
  seedRoomsDemo(c.env.db);
  seedPhotos(c.env.db);
  seedSheetsDemo(c.env.db);
  seedRetentionDemo(c.env.db);
  return c.json({ ok: true });
});

app.all('/api/*', (c) => err(c, 404, 'Rota não encontrada.'));

export default app;
