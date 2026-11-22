// Dados de demonstração. Tudo é gerado em volta de um ponto central
// (padrão: Av. Paulista, São Paulo). O admin pode recentralizar na localização dele.
import { hashPassword } from './lib.js';

export const DEFAULT_CENTER = { lat: -23.5614, lng: -46.6559, label: 'São Paulo, SP' };
export const DEMO_PASSWORD = 'demo123';

function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function offset(center, km, angle) {
  const dLat = (km * Math.cos(angle)) / 111;
  const dLng = (km * Math.sin(angle)) / (111 * Math.cos((center.lat * Math.PI) / 180));
  return { lat: center.lat + dLat, lng: center.lng + dLng };
}

const dayPlus = (n) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const FIRST = ['Mariana', 'Pedro', 'Juliana', 'Rafael', 'Camila', 'Lucas', 'Fernanda', 'Gustavo', 'Beatriz', 'Thiago', 'Larissa', 'Bruno', 'Patrícia', 'Diego', 'Renata', 'Felipe', 'Aline', 'Rodrigo'];
const LAST = ['Oliveira', 'Santos', 'Pereira', 'Costa', 'Rodrigues', 'Almeida', 'Nascimento', 'Carvalho', 'Ribeiro', 'Martins', 'Gomes', 'Barbosa', 'Rocha', 'Dias', 'Teixeira', 'Moreira', 'Cardoso', 'Mendes'];

const RANDOM_PROS = [
  ['medico', 'CRM', ['Clínica geral'], 1100],
  ['medico', 'CRM', ['Pediatria'], 1300],
  ['medico', 'CRM', ['Medicina de emergência', 'Clínica geral'], 1400],
  ['medico', 'CRM', ['Cardiologia'], 1800],
  ['medico', 'CRM', ['Ginecologia e obstetrícia'], 1500],
  ['dentista', 'CRO', ['Clínica geral'], 450],
  ['dentista', 'CRO', ['Ortodontia'], 600],
  ['dentista', 'CRO', ['Endodontia'], 550],
  ['nutricionista', 'CRN', ['Nutrição clínica'], 280],
  ['nutricionista', 'CRN', ['Nutrição esportiva'], 320],
  ['fisioterapeuta', 'CREFITO', ['Ortopédica'], 300],
  ['fisioterapeuta', 'CREFITO', ['Respiratória'], 350],
  ['psicologo', 'CRP', ['TCC'], 250],
  ['psicologo', 'CRP', ['Infantil'], 260],
  ['enfermeiro', 'COREN', ['Urgência e emergência'], 400],
  ['enfermeiro', 'COREN', ['Estética'], 350],
  ['fonoaudiologo', 'CRFa', ['Linguagem'], 260],
  ['biomedico', 'CRBM', ['Estética'], 380],
];

const RANDOM_SPACES = [
  ['Policlínica Bem Viver', 'policlinica', ['Clínica geral', 'Pediatria', 'Nutrição clínica'], ['Maca', 'Recepção', 'Ar-condicionado', 'Acessibilidade']],
  ['Sorriso Center Odontologia', 'clinica', ['Clínica geral', 'Ortodontia', 'Endodontia'], ['Cadeira odontológica', 'Raio-X', 'Autoclave']],
  ['PA Saúde 24h', 'pronto_atendimento', ['Medicina de emergência', 'Urgência e emergência'], ['Maca', 'Desfibrilador', 'Raio-X']],
  ['Consultórios Jardins', 'sala_avulsa', [], ['Maca', 'Wi-Fi', 'Recepção', 'Ar-condicionado']],
  ['Instituto Movimento', 'clinica', ['Ortopédica', 'Esportiva', 'Nutrição esportiva'], ['Maca', 'Estacionamento']],
  ['Hospital Dia Santa Clara', 'hospital', ['Clínica geral', 'Cardiologia', 'Ginecologia e obstetrícia'], ['Ultrassom', 'Raio-X', 'Desfibrilador']],
];

export async function seedDemo(db, center = DEFAULT_CENTER) {
  const salt = 'demo-salt';
  const hash = await hashPassword(DEMO_PASSWORD, salt);
  const r = rng(42);
  const sql = db.ctx.storage.sql;
  const one = (q, ...a) => sql.exec(q, ...a).toArray()[0];
  const ins = (q, ...a) => {
    sql.exec(q, ...a.map((v) => (v === undefined ? null : v)));
    return one('SELECT last_insert_rowid() AS id').id;
  };
  const user = (email, role, name, phone, verified = 1) =>
    ins('INSERT INTO users (email, pass_hash, salt, role, name, phone, verified, is_demo) VALUES (?,?,?,?,?,?,?,1)', email, hash, salt, role, name, phone, verified);
  const pro = (id, p) =>
    ins(
      `INSERT INTO professionals (user_id, profession, specialties, council, reg_number, reg_uf, bio, education, experience, procedures, lat, lng, city_label, radius_km, min_rate, available_days, available_shifts)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, p.profession, JSON.stringify(p.specialties), p.council, p.reg, 'SP', p.bio, p.education, p.experience, p.procedures, p.lat, p.lng, center.label, p.radius, p.min,
      JSON.stringify(p.days || ['Seg', 'Ter', 'Qua', 'Qui', 'Sex']), JSON.stringify(p.shifts || ['Manhã', 'Tarde']),
    );
  const space = (id, s) =>
    ins(
      `INSERT INTO spaces (user_id, space_type, description, address, lat, lng, city_label, structure, specialties_offered, specialties_sought)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      id, s.type, s.description, s.address, s.lat, s.lng, center.label, JSON.stringify(s.structure), JSON.stringify(s.offered), JSON.stringify(s.sought),
    );
  const listing = (l) =>
    ins(
      `INSERT INTO listings (space_id, kind, title, profession, specialty, date, start_time, end_time, patients, price, urgent, description, status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      l.space, l.kind, l.title, l.profession, l.specialty, l.date, l.start, l.end, l.patients, l.price, l.urgent ? 1 : 0, l.description, l.status || 'aberta',
    );

  sql.exec(`INSERT OR REPLACE INTO settings (key, value) VALUES ('fee_pct', '15'), ('center', ?)`, JSON.stringify(center));

  // Contas de demonstração fixas
  const admin = user('admin@demo.com', 'admin', 'Equipe Plantonistas', '(11) 90000-0000');
  const ana = user('ana@demo.com', 'pro', 'Dra. Ana Souza', '(11) 98888-1111');
  pro(ana, {
    profession: 'medico', specialties: ['Clínica geral', 'Medicina de emergência'], council: 'CRM', reg: '123456',
    bio: 'Médica generalista com foco em pronto atendimento. Gosto de plantões diurnos e atendimento humanizado.',
    education: 'Medicina pela USP (2018). Residência em Clínica Médica no HC-FMUSP (2021).',
    experience: '4 anos em pronto atendimento adulto e 2 anos em UBS.',
    procedures: 'Suturas, drenagem de abscesso, ECG, atendimento de urgência.',
    ...offset(center, 1.2, 0.8), radius: 15, min: 1200, days: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'], shifts: ['Manhã', 'Tarde', 'Noite'],
  });
  const carlos = user('carlos@demo.com', 'pro', 'Dr. Carlos Lima', '(11) 97777-2222');
  pro(carlos, {
    profession: 'dentista', specialties: ['Clínica geral', 'Endodontia'], council: 'CRO', reg: '98765',
    bio: 'Dentista clínico geral e endodontista. Procuro turnos e salas para atender meus pacientes.',
    education: 'Odontologia pela Unifesp (2019). Especialização em Endodontia (2022).',
    experience: '5 anos em clínicas populares e consultório próprio.',
    procedures: 'Restaurações, canal, extrações simples, profilaxia.',
    ...offset(center, 2.5, 2.4), radius: 10, min: 500,
  });

  const clinica = user('clinica@demo.com', 'space', 'Clínica Vida Plena', '(11) 3333-4444');
  const cPos = offset(center, 0.8, 4.0);
  space(clinica, {
    type: 'clinica', description: 'Clínica multiprofissional com 12 consultórios, atendimento particular e convênios.',
    address: 'Rua Haddock Lobo, 500', ...cPos,
    structure: ['Maca', 'Cadeira odontológica', 'Raio-X', 'Recepção', 'Ar-condicionado', 'Acessibilidade'],
    offered: ['Clínica geral', 'Pediatria', 'Nutrição clínica', 'Ortodontia'], sought: ['Clínica geral', 'Medicina de emergência', 'Clínica geral (odonto)', 'Nutrição clínica'],
  });
  const salas = user('salas@demo.com', 'space', 'Espaço Saúde Coworking', '(11) 3555-6666');
  space(salas, {
    type: 'sala_avulsa', description: 'Coworking de saúde com 8 salas equipadas, recepção compartilhada e agendamento por turno.',
    address: 'Alameda Santos, 1200', ...offset(center, 1.5, 5.5),
    structure: ['Maca', 'Cadeira odontológica', 'Wi-Fi', 'Recepção', 'Ar-condicionado', 'Autoclave'], offered: [], sought: [],
  });

  // Profissionais aleatórios
  const proIds = [];
  RANDOM_PROS.forEach(([profession, council, specialties, min], i) => {
    const name = `${profession === 'medico' || profession === 'dentista' ? (i % 2 ? 'Dr. ' : 'Dra. ') : ''}${FIRST[i]} ${LAST[(i * 7) % LAST.length]}`;
    const id = user(`pro${i + 1}@demo.com`, 'pro', name, `(11) 9${String(8000 + i * 37).padStart(4, '0')}-${String(1000 + i * 91).slice(0, 4)}`, i % 4 === 3 ? 0 : 1);
    pro(id, {
      profession, specialties, council, reg: String(100000 + Math.floor(r() * 800000)),
      bio: `Profissional de ${specialties[0].toLowerCase()} com experiência em atendimento ambulatorial.`,
      education: 'Graduação em universidade federal, pós-graduação na área.',
      experience: `${2 + (i % 9)} anos de experiência.`,
      procedures: '',
      ...offset(center, 0.5 + r() * 12, r() * Math.PI * 2), radius: 8 + Math.floor(r() * 4) * 5, min,
    });
    proIds.push(id);
  });

  // Espaços aleatórios
  const spaceIds = [];
  RANDOM_SPACES.forEach(([name, type, sought, structure], i) => {
    const id = user(`espaco${i + 1}@demo.com`, 'space', name, `(11) 3${String(100 + i * 11)}-${String(2000 + i * 77)}`);
    space(id, {
      type, description: `${name}: estrutura completa para atendimento.`, address: `Rua Exemplo, ${100 + i * 50}`,
      ...offset(center, 1 + r() * 9, r() * Math.PI * 2), structure, offered: sought, sought,
    });
    spaceIds.push(id);
  });

  // Plantões da Clínica Vida Plena
  const L = [];
  L.push(listing({ space: clinica, kind: 'plantao', title: 'Plantão clínica geral (cobertura de férias)', profession: 'medico', specialty: 'Clínica geral', date: dayPlus(1), start: '07:00', end: '19:00', patients: 28, price: 1600, urgent: 1, description: 'Médico titular de férias. Agenda cheia, prontuário eletrônico. Urgente!' }));
  L.push(listing({ space: clinica, kind: 'plantao', title: 'Plantão 12h clínica geral', profession: 'medico', specialty: 'Clínica geral', date: dayPlus(3), start: '07:00', end: '19:00', patients: 24, price: 1500, description: 'Atendimento adulto, retornos e primeiras consultas.' }));
  L.push(listing({ space: clinica, kind: 'plantao', title: 'Turno odontologia clínica geral', profession: 'dentista', specialty: 'Clínica geral', date: dayPlus(2), start: '08:00', end: '14:00', patients: 10, price: 700, description: 'Restaurações e profilaxias agendadas.' }));
  L.push(listing({ space: clinica, kind: 'plantao', title: 'Turno nutrição (4h)', profession: 'nutricionista', specialty: 'Nutrição clínica', date: dayPlus(4), start: '14:00', end: '18:00', patients: 8, price: 400, description: 'Consultas de reeducação alimentar.' }));
  L.push(listing({ space: clinica, kind: 'plantao', title: 'Plantão pediatria sábado', profession: 'medico', specialty: 'Pediatria', date: dayPlus(6), start: '08:00', end: '14:00', patients: 18, price: 1300, description: 'Puericultura e consultas de rotina.' }));

  // Plantões de outros espaços
  const sp = spaceIds;
  L.push(listing({ space: sp[2], kind: 'plantao', title: 'Plantão noturno PA adulto', profession: 'medico', specialty: 'Medicina de emergência', date: dayPlus(2), start: '19:00', end: '07:00', patients: 35, price: 2000, description: 'Plantão noturno com 2 médicos na escala.' }));
  L.push(listing({ space: sp[2], kind: 'plantao', title: 'Enfermeiro(a) plantão diurno', profession: 'enfermeiro', specialty: 'Urgência e emergência', date: dayPlus(1), start: '07:00', end: '19:00', patients: 30, price: 550, urgent: 1, description: 'Cobertura de falta.' }));
  L.push(listing({ space: sp[0], kind: 'plantao', title: 'Clínica geral manhã', profession: 'medico', specialty: 'Clínica geral', date: dayPlus(5), start: '07:00', end: '13:00', patients: 16, price: 900, description: 'Valor abaixo do mínimo de alguns profissionais: use contraproposta.' }));
  L.push(listing({ space: sp[0], kind: 'plantao', title: 'Nutricionista tarde', profession: 'nutricionista', specialty: 'Nutrição clínica', date: dayPlus(3), start: '13:00', end: '18:00', patients: 9, price: 380 }));
  L.push(listing({ space: sp[1], kind: 'plantao', title: 'Dentista turno manhã', profession: 'dentista', specialty: 'Clínica geral', date: dayPlus(2), start: '08:00', end: '13:00', patients: 9, price: 650 }));
  L.push(listing({ space: sp[1], kind: 'plantao', title: 'Endodontia (agenda de canais)', profession: 'dentista', specialty: 'Endodontia', date: dayPlus(7), start: '13:00', end: '19:00', patients: 6, price: 900 }));
  L.push(listing({ space: sp[4], kind: 'plantao', title: 'Fisioterapia ortopédica', profession: 'fisioterapeuta', specialty: 'Ortopédica', date: dayPlus(3), start: '07:00', end: '12:00', patients: 10, price: 420 }));
  L.push(listing({ space: sp[5], kind: 'plantao', title: 'Plantão cardiologia ambulatorial', profession: 'medico', specialty: 'Cardiologia', date: dayPlus(8), start: '08:00', end: '17:00', patients: 20, price: 2400 }));
  L.push(listing({ space: sp[5], kind: 'plantao', title: 'Plantão 12h clínica médica', profession: 'medico', specialty: 'Clínica geral', date: dayPlus(4), start: '19:00', end: '07:00', patients: 0, price: 1800, description: 'Enfermaria, cerca de 15 leitos.' }));

  // Salas para aluguel
  L.push(listing({ space: salas, kind: 'sala', title: 'Sala 3 com maca (turno manhã)', profession: null, date: dayPlus(2), start: '08:00', end: '12:00', price: 120, description: 'Sala de 12 m² com maca, pia e ar-condicionado.' }));
  L.push(listing({ space: salas, kind: 'sala', title: 'Consultório odontológico (turno tarde)', profession: 'dentista', date: dayPlus(3), start: '13:00', end: '18:00', price: 220, description: 'Cadeira odontológica completa, autoclave compartilhada.' }));
  L.push(listing({ space: salas, kind: 'sala', title: 'Sala de psicologia (noite)', profession: 'psicologo', date: dayPlus(1), start: '18:00', end: '22:00', price: 90, description: 'Sala acolhedora com poltronas e isolamento acústico.' }));
  L.push(listing({ space: salas, kind: 'sala', title: 'Sala 5 ampla (dia inteiro)', profession: null, date: dayPlus(5), start: '08:00', end: '18:00', price: 260, description: 'Ideal para nutrição ou fisioterapia.' }));
  L.push(listing({ space: sp[3], kind: 'sala', title: 'Consultório Jardins (manhã)', profession: null, date: dayPlus(2), start: '08:00', end: '12:00', price: 150 }));
  L.push(listing({ space: sp[3], kind: 'sala', title: 'Consultório Jardins (tarde)', profession: null, date: dayPlus(4), start: '13:00', end: '18:00', price: 150 }));

  // Interesses já existentes, para a demo ter movimento
  const like = (listingId, proId, side, value = 'like', counter = null) =>
    sql.exec('INSERT OR IGNORE INTO likes (listing_id, pro_id, side, value, counter_offer) VALUES (?,?,?,?,?)', listingId, proId, side, value, counter);
  const medicos = proIds.slice(0, 5);
  like(L[0], medicos[0], 'pro');
  like(L[0], medicos[2], 'pro');
  like(L[1], medicos[2], 'pro', 'like', 1600);
  like(L[2], proIds[5], 'pro');
  like(L[3], proIds[8], 'pro');
  like(L[14], proIds[12], 'pro');
  like(L[15], carlos, 'pro');
  // Clínica já curtiu a Ana num plantão: quando a Ana curtir, vira match
  like(L[5], ana, 'space');

  // Um match já existente entre Ana e Clínica Vida Plena, com conversa
  like(L[4], ana, 'pro');
  like(L[4], ana, 'space');
  const fee = 15;
  const m1 = ins('INSERT INTO matches (listing_id, pro_id, status, agreed_price, fee_pct) VALUES (?,?,?,?,?)', L[4], ana, 'match', 1300, fee);
  ins('INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m1, clinica, 'Olá, Dra. Ana! Vimos seu perfil e adoraríamos ter você no plantão de pediatria de sábado.');
  ins('INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m1, ana, 'Oi! Tenho interesse sim. A agenda já está fechada?');

  // Um plantão confirmado entre Carlos e o Sorriso Center
  like(L[9], carlos, 'pro');
  like(L[9], carlos, 'space');
  ins("INSERT INTO matches (listing_id, pro_id, status, agreed_price, fee_pct, confirmed_at) VALUES (?,?,?,?,?,datetime('now'))", L[9], carlos, 'confirmado', 650, fee);
  sql.exec("UPDATE listings SET status='preenchida' WHERE id=?", L[9]);

  return { admin, ana, carlos, clinica, salas };
}

// Move todos os dados de demonstração para perto de um novo ponto.
export function recenterDemo(db, center) {
  const sql = db.ctx.storage.sql;
  const row = sql.exec("SELECT value FROM settings WHERE key='center'").toArray()[0];
  const old = row ? JSON.parse(row.value) : DEFAULT_CENTER;
  const dLat = center.lat - old.lat;
  const dLng = center.lng - old.lng;
  const label = center.label || old.label;
  sql.exec('UPDATE professionals SET lat = lat + ?, lng = lng + ?, city_label = ? WHERE user_id IN (SELECT id FROM users WHERE is_demo = 1)', dLat, dLng, label);
  sql.exec('UPDATE spaces SET lat = lat + ?, lng = lng + ?, city_label = ? WHERE user_id IN (SELECT id FROM users WHERE is_demo = 1)', dLat, dLng, label);
  sql.exec("INSERT OR REPLACE INTO settings (key, value) VALUES ('center', ?)", JSON.stringify({ lat: center.lat, lng: center.lng, label }));
}
