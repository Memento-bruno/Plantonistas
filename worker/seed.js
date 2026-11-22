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
  sql.exec('UPDATE professionals SET lat = lat + ?, lng = lng + ?, city_label = ? WHERE user_id IN (SELECT id FROM users WHERE is_demo = 1 AND email NOT LIKE \'gsp-%\')', dLat, dLng, label);
  sql.exec('UPDATE spaces SET lat = lat + ?, lng = lng + ?, city_label = ? WHERE user_id IN (SELECT id FROM users WHERE is_demo = 1 AND email NOT LIKE \'gsp-%\')', dLat, dLng, label);
  sql.exec("INSERT OR REPLACE INTO settings (key, value) VALUES ('center', ?)", JSON.stringify({ lat: center.lat, lng: center.lng, label }));
}

// ---------- Grande São Paulo: dados extras espalhados por cidades e bairros ----------
const GSP = [
  ['Centro, São Paulo', -23.5505, -46.6333], ['Pinheiros, São Paulo', -23.5665, -46.692], ['Vila Mariana, São Paulo', -23.589, -46.634],
  ['Tatuapé, São Paulo', -23.54, -46.576], ['Santana, São Paulo', -23.502, -46.625], ['Santo Amaro, São Paulo', -23.654, -46.709],
  ['Lapa, São Paulo', -23.527, -46.705], ['Itaquera, São Paulo', -23.536, -46.456], ['Guarulhos', -23.4543, -46.5337],
  ['Santo André', -23.6639, -46.5383], ['São Bernardo do Campo', -23.6914, -46.5646], ['São Caetano do Sul', -23.6229, -46.5548],
  ['Diadema', -23.6861, -46.6228], ['Mauá', -23.6677, -46.4613], ['Osasco', -23.5325, -46.7917],
  ['Barueri', -23.5057, -46.879], ['Taboão da Serra', -23.6019, -46.7526],
];
const GSP_PROS = [
  ['medico', 'CRM', 'Clínica geral', 1100], ['medico', 'CRM', 'Pediatria', 1300], ['medico', 'CRM', 'Medicina de emergência', 1500],
  ['medico', 'CRM', 'Ginecologia e obstetrícia', 1500], ['medico', 'CRM', 'Medicina da família', 1000], ['dentista', 'CRO', 'Clínica geral', 450],
  ['dentista', 'CRO', 'Ortodontia', 600], ['dentista', 'CRO', 'Odontopediatria', 500], ['nutricionista', 'CRN', 'Nutrição clínica', 280],
  ['fisioterapeuta', 'CREFITO', 'Ortopédica', 300], ['psicologo', 'CRP', 'Clínica', 240], ['enfermeiro', 'COREN', 'Urgência e emergência', 400],
  ['fonoaudiologo', 'CRFa', 'Linguagem', 260], ['biomedico', 'CRBM', 'Estética', 380], ['farmaceutico', 'CRF', 'Farmácia clínica', 300],
  ['terapeuta_ocupacional', 'CREFITO', 'Infantil', 280],
];
const GSP_FIRST = ['Amanda', 'Caio', 'Débora', 'Eduardo', 'Gabriela', 'Henrique', 'Isabela', 'João', 'Karina', 'Leonardo', 'Marina', 'Nicolas', 'Olívia', 'Paulo', 'Raquel', 'Samuel', 'Tatiana', 'Vinícius', 'Yasmin', 'André', 'Bianca', 'Daniel', 'Elaine', 'Fábio'];
const GSP_CLINICS = ['Clínica Saúde', 'Policlínica', 'Centro Médico', 'Clínica Popular', 'Instituto Bem-Estar', 'Clínica Família'];
const GSP_ROOMS = ['Consultórios', 'Coworking Saúde', 'Espaço Clínico', 'Salas Médicas'];
const GSP_JOBS = [
  ['medico', 'Clínica geral', 'Plantão clínica geral', '07:00', '19:00', 1500, 24], ['medico', 'Pediatria', 'Plantão pediatria', '08:00', '14:00', 1400, 16],
  ['medico', 'Medicina de emergência', 'Plantão noturno PA', '19:00', '07:00', 1900, 30], ['medico', 'Ginecologia e obstetrícia', 'Ambulatório de ginecologia', '13:00', '19:00', 1700, 12],
  ['dentista', 'Clínica geral', 'Turno odontologia', '08:00', '14:00', 650, 9], ['dentista', 'Ortodontia', 'Manutenção de aparelhos', '13:00', '19:00', 800, 14],
  ['nutricionista', 'Nutrição clínica', 'Turno nutrição', '14:00', '18:00', 380, 8], ['fisioterapeuta', 'Ortopédica', 'Fisioterapia ortopédica', '07:00', '12:00', 420, 10],
  ['psicologo', 'Clínica', 'Atendimentos de psicologia', '13:00', '19:00', 400, 6], ['enfermeiro', 'Urgência e emergência', 'Enfermeiro(a) plantão diurno', '07:00', '19:00', 560, 30],
  ['fonoaudiologo', 'Linguagem', 'Fonoaudiologia infantil', '08:00', '12:00', 340, 6],
];
const GSP_SALAS = [
  ['Sala com maca (manhã)', null, '08:00', '12:00', 110], ['Sala com maca (tarde)', null, '13:00', '18:00', 130], ['Consultório odontológico (manhã)', 'dentista', '08:00', '12:00', 200],
  ['Sala de psicologia (noite)', 'psicologo', '18:00', '22:00', 90], ['Sala ampla (dia inteiro)', null, '08:00', '18:00', 250],
];

// Sempre nas coordenadas reais da Grande São Paulo (não acompanha o botão "trazer a demo para perto").
const GSP_VERSION = '3';
export async function seedRegion(db) {
  const sql = db.ctx.storage.sql;
  const v = sql.exec("SELECT value FROM settings WHERE key='gsp_v'").toArray()[0]?.value;
  if (v === GSP_VERSION) return;
  // Remove uma carga anterior desta região antes de recriar.
  const ids = "(SELECT id FROM users WHERE email LIKE 'gsp-%')";
  sql.exec(`DELETE FROM messages WHERE match_id IN (SELECT m.id FROM matches m JOIN listings l ON l.id=m.listing_id WHERE l.space_id IN ${ids} OR m.pro_id IN ${ids})`);
  sql.exec(`DELETE FROM matches WHERE pro_id IN ${ids} OR listing_id IN (SELECT id FROM listings WHERE space_id IN ${ids})`);
  sql.exec(`DELETE FROM likes WHERE pro_id IN ${ids} OR listing_id IN (SELECT id FROM listings WHERE space_id IN ${ids})`);
  sql.exec(`DELETE FROM listings WHERE space_id IN ${ids}`);
  sql.exec(`DELETE FROM professionals WHERE user_id IN ${ids}`);
  sql.exec(`DELETE FROM space_photos WHERE space_id IN ${ids}`);
  sql.exec(`DELETE FROM spaces WHERE user_id IN ${ids}`);
  sql.exec("DELETE FROM users WHERE email LIKE 'gsp-%'");
  sql.exec("INSERT OR REPLACE INTO settings (key, value) VALUES ('gsp_v', ?)", GSP_VERSION);
  const salt = 'demo-salt';
  const hash = await hashPassword(DEMO_PASSWORD, salt);
  const r = rng(2026);
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const dLat = 0;
  const dLng = 0;
  const moved = false;
  const center = DEFAULT_CENTER;
  const ins = (q, ...a) => {
    sql.exec(q, ...a.map((v) => (v === undefined ? null : v)));
    return sql.exec('SELECT last_insert_rowid() AS id').toArray()[0].id;
  };
  let n = 0;
  GSP.forEach(([city, lat, lng], ci) => {
    const at = (km) => {
      const o = offset({ lat: lat + dLat, lng: lng + dLng }, r() * km, r() * Math.PI * 2);
      return o;
    };
    const label = moved ? center.label : city;
    const short = city.split(',')[0];
    // 5 profissionais por local
    for (let k = 0; k < 5; k++) {
      n++;
      const [profession, council, spec, min] = GSP_PROS[(ci * 5 + k * 3) % GSP_PROS.length];
      const doc = profession === 'medico' || profession === 'dentista';
      const first = pick(GSP_FIRST);
      const female = /a$/.test(first) || ['Raquel', 'Yasmin', 'Elaine'].includes(first);
      const name = `${doc ? (female ? 'Dra. ' : 'Dr. ') : ''}${first} ${pick(LAST)}`;
      const id = ins('INSERT INTO users (email, pass_hash, salt, role, name, phone, verified, is_demo) VALUES (?,?,?,?,?,?,?,1)',
        `gsp-pro${n}@demo.com`, hash, salt, 'pro', name, `(11) 9${6000 + n}-${1000 + ((n * 37) % 9000)}`, n % 5 === 0 ? 0 : 1);
      const p = at(2.5);
      ins(`INSERT INTO professionals (user_id, profession, specialties, council, reg_number, reg_uf, bio, education, experience, procedures, lat, lng, city_label, radius_km, min_rate, available_days, available_shifts)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id, profession, JSON.stringify([spec]), council, String(100000 + Math.floor(r() * 800000)), 'SP',
        `Atendo em ${short} e região. Experiência em ${spec.toLowerCase()}.`, 'Graduação e pós-graduação na área.', `${2 + Math.floor(r() * 14)} anos de experiência.`, '',
        p.lat, p.lng, label, 10 + Math.floor(r() * 5) * 5, Math.round((min * (0.85 + r() * 0.3)) / 10) * 10,
        JSON.stringify(['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].filter(() => r() > 0.3)), JSON.stringify(['Manhã', 'Tarde', 'Noite'].filter(() => r() > 0.35)));
    }
    // 1 clínica com plantões + 1 espaço com salas
    const cName = `${GSP_CLINICS[ci % GSP_CLINICS.length]} ${short}`;
    const cId = ins('INSERT INTO users (email, pass_hash, salt, role, name, phone, verified, is_demo) VALUES (?,?,?,?,?,?,?,1)',
      `gsp-clinica${ci + 1}@demo.com`, hash, salt, 'space', cName, `(11) 3${200 + ci}-${4000 + ci * 53}`, 1);
    const cp = at(1.8);
    const jobs = [0, 1, 2].map((j) => GSP_JOBS[(ci * 3 + j * 4) % GSP_JOBS.length]);
    ins('INSERT INTO spaces (user_id, space_type, description, address, lat, lng, city_label, structure, specialties_offered, specialties_sought) VALUES (?,?,?,?,?,?,?,?,?,?)',
      cId, ['clinica', 'policlinica', 'pronto_atendimento', 'hospital'][ci % 4], `${cName}: atendimento particular e convênios.`, `Av. Principal, ${100 + ci * 37}`,
      cp.lat, cp.lng, label, JSON.stringify(['Maca', 'Recepção', 'Ar-condicionado', 'Acessibilidade']), JSON.stringify(jobs.map((j) => j[1])), JSON.stringify(jobs.map((j) => j[1])));
    jobs.forEach(([profession, spec, title, start, end, price, patients], j) => {
      ins(`INSERT INTO listings (space_id, kind, title, profession, specialty, date, start_time, end_time, patients, price, urgent, description) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        cId, 'plantao', title, profession, spec, dayPlus(1 + ((ci + j * 3) % 9)), start, end, patients, Math.round((price * (0.9 + r() * 0.3)) / 10) * 10,
        (ci + j) % 7 === 0 ? 1 : 0, `Atendimento em ${short}.`);
    });
    const rName = `${GSP_ROOMS[ci % GSP_ROOMS.length]} ${short}`;
    const rId = ins('INSERT INTO users (email, pass_hash, salt, role, name, phone, verified, is_demo) VALUES (?,?,?,?,?,?,?,1)',
      `gsp-salas${ci + 1}@demo.com`, hash, salt, 'space', rName, `(11) 3${500 + ci}-${6000 + ci * 41}`, 1);
    const rp = at(1.8);
    ins('INSERT INTO spaces (user_id, space_type, description, address, lat, lng, city_label, structure, specialties_offered, specialties_sought) VALUES (?,?,?,?,?,?,?,?,?,?)',
      rId, ci % 2 ? 'consultorio' : 'sala_avulsa', `${rName}: salas equipadas por turno.`, `Rua do Comércio, ${50 + ci * 29}`,
      rp.lat, rp.lng, label, JSON.stringify(['Maca', 'Wi-Fi', 'Recepção', 'Ar-condicionado']), '[]', '[]');
    [0, 1].forEach((j) => {
      const [title, profession, start, end, price] = GSP_SALAS[(ci + j * 2) % GSP_SALAS.length];
      ins(`INSERT INTO listings (space_id, kind, title, profession, specialty, date, start_time, end_time, patients, price, urgent, description) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        rId, 'sala', title, profession, null, dayPlus(1 + ((ci * 2 + j * 4) % 9)), start, end, null, Math.round((price * (0.9 + r() * 0.3)) / 10) * 10, 0, `Sala em ${short}.`);
    });
  });
  // As contas de demonstração principais enxergam a região toda.
  sql.exec("UPDATE professionals SET radius_km = 60 WHERE user_id IN (SELECT id FROM users WHERE email IN ('ana@demo.com','carlos@demo.com'))");
}

// Ilustrações fictícias (public/demo) para todo espaço de demonstração que ainda não tem fotos.
const CLINIC_SCENES = ['fachada', 'recepcao', 'consultorio', 'procedimentos', 'espera'];
const ROOM_SCENES = ['maca', 'consultorio', 'ampla', 'odonto', 'espera', 'recepcao'];
export function seedPhotos(db) {
  const sql = db.ctx.storage.sql;
  const rows = sql.exec(`SELECT u.id, s.space_type,
      (SELECT COUNT(*) FROM listings l WHERE l.space_id = u.id AND l.kind = 'sala') AS salas,
      (SELECT COUNT(*) FROM listings l WHERE l.space_id = u.id AND l.kind = 'plantao') AS plantoes
    FROM users u JOIN spaces s ON s.user_id = u.id
    WHERE u.is_demo = 1 AND NOT EXISTS (SELECT 1 FROM space_photos p WHERE p.space_id = u.id)`).toArray();
  for (const row of rows) {
    const scenes = row.salas > row.plantoes ? ROOM_SCENES : CLINIC_SCENES;
    const pal = (row.id % 3) + 1;
    for (let i = 0; i < 3; i++) {
      const scene = i === 0 ? scenes[0] : scenes[1 + ((row.id + i * 2) % (scenes.length - 1))];
      sql.exec('INSERT INTO space_photos (space_id, data) VALUES (?, ?)', row.id, `/demo/${scene}-${pal}.svg`);
    }
  }
}

// Movimento para a conta demo de locador (salas@demo.com): um pedido pendente,
// uma reserva confirmada e uma concluída com avaliação. Roda uma vez por banco.
export function seedRoomsDemo(db) {
  const sql = db.ctx.storage.sql;
  const get = (q, ...a) => sql.exec(q, ...a).toArray()[0];
  // Perfil da Dra. Ana amplo o bastante para a demo ter plantões variados depois do filtro por perfil.
  if (get("SELECT value FROM settings WHERE key='ana_demo_v'")?.value !== '1') {
    sql.exec("INSERT OR REPLACE INTO settings (key, value) VALUES ('ana_demo_v', '1')");
    sql.exec("UPDATE professionals SET specialties = ?, available_days = ?, available_shifts = ? WHERE user_id IN (SELECT id FROM users WHERE email = 'ana@demo.com')",
      JSON.stringify(['Clínica geral', 'Medicina de emergência', 'Pediatria', 'Medicina da família']), JSON.stringify(['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']), JSON.stringify(['Manhã', 'Tarde', 'Noite']));
  }
  if (get("SELECT value FROM settings WHERE key='salas_demo_v'")?.value === '1') return;
  const idOf = (email) => get('SELECT id FROM users WHERE email = ?', email)?.id;
  const salas = idOf('salas@demo.com');
  const carlos = idOf('carlos@demo.com');
  const ana = idOf('ana@demo.com');
  sql.exec("INSERT OR REPLACE INTO settings (key, value) VALUES ('salas_demo_v', '1')");
  if (!salas || !carlos || !ana) return;
  const other = get("SELECT u.id FROM users u JOIN professionals p ON p.user_id = u.id WHERE u.is_demo = 1 AND u.verified = 1 AND p.profession IN ('nutricionista','psicologo','fisioterapeuta') ORDER BY u.id LIMIT 1")?.id || ana;
  const last = () => get('SELECT last_insert_rowid() AS id').id;
  const listing = (title, profession, date, start, end, price, status, description) => {
    sql.exec('INSERT INTO listings (space_id, kind, title, profession, date, start_time, end_time, price, status, description) VALUES (?,?,?,?,?,?,?,?,?,?)', salas, 'sala', title, profession, date, start, end, price, status, description);
    return last();
  };
  const like = (l, p, side) => sql.exec("INSERT OR REPLACE INTO likes (listing_id, pro_id, side, value) VALUES (?,?,?,'like')", l, p, side);
  const match = (l, p, status, price, confirmed) => {
    like(l, p, 'pro'); like(l, p, 'space');
    sql.exec(`INSERT INTO matches (listing_id, pro_id, status, agreed_price, fee_pct, confirmed_at) VALUES (?,?,?,?,15,${confirmed ? "datetime('now')" : 'NULL'})`, l, p, status, price);
    return last();
  };
  const msg = (m, from, body) => sql.exec('INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m, from, body);

  // 1. Pedido pendente: Dr. Carlos quer o consultório odontológico.
  const pend = listing('Consultório odontológico (sábado manhã)', 'dentista', dayPlus(4), '08:00', '12:00', 200, 'aberta', 'Cadeira odontológica completa, autoclave compartilhada.');
  const m1 = match(pend, carlos, 'match', 200, false);
  msg(m1, carlos, 'Olá! Gostaria de reservar o consultório no sábado de manhã. Posso levar meu próprio instrumental?');

  // 2. Reserva confirmada: Dra. Ana, sala com maca.
  const conf = listing('Sala 2 com maca (tarde)', null, dayPlus(2), '13:00', '18:00', 130, 'preenchida', 'Sala de 12 m² com maca, pia e ar-condicionado.');
  const m2 = match(conf, ana, 'confirmado', 130, true);
  msg(m2, ana, 'Boa tarde! Preciso da sala para atender 6 pacientes.');
  msg(m2, salas, 'Reserva confirmada. A recepção abre às 12h30 e a chave fica com a secretária.');

  // 3. Reserva concluída e avaliada pelos dois lados.
  const done = listing('Sala 5 ampla (manhã)', null, dayPlus(-3), '08:00', '12:00', 140, 'preenchida', 'Ideal para nutrição ou fisioterapia.');
  const m3 = match(done, other, 'concluido', 140, true);
  msg(m3, salas, 'Obrigado por usar o espaço! Qualquer coisa, é só chamar.');
  sql.exec('INSERT OR IGNORE INTO ratings (match_id, from_user, to_user, stars, comment) VALUES (?,?,?,?,?)', m3, salas, other, 5, 'Pontual e deixou a sala em ordem.');
  sql.exec('INSERT OR IGNORE INTO ratings (match_id, from_user, to_user, stars, comment) VALUES (?,?,?,?,?)', m3, other, salas, 5, 'Sala limpa, recepção atenciosa.');
}

// Conteúdo de demonstração das funções da onda 2: ficha dos plantões, salas cadastradas, documentos e avisos. Roda uma vez por banco.
export function seedSheetsDemo(db) {
  const sql = db.ctx.storage.sql;
  const get = (q, ...a) => sql.exec(q, ...a).toArray()[0];
  if (get("SELECT value FROM settings WHERE key='fichas_demo_v'")?.value === '1') return;
  sql.exec("INSERT OR REPLACE INTO settings (key, value) VALUES ('fichas_demo_v', '1')");
  const idOf = (email) => get('SELECT id FROM users WHERE email = ?', email)?.id;

  // Ficha em todos os plantões de demonstração que ainda não têm.
  const SECT = ['Ambulatório', 'Pronto atendimento', 'Consultório', 'Enfermaria'];
  const TERMS = ['Em até 7 dias', 'Em até 15 dias', 'Em até 30 dias', 'No dia do plantão'];
  const rows = sql.exec("SELECT l.id, l.start_time, l.end_time, l.profession, l.title FROM listings l JOIN users u ON u.id = l.space_id WHERE u.is_demo = 1 AND l.kind = 'plantao' AND (l.details IS NULL OR l.details = '{}')").toArray();
  for (const l of rows) {
    const h = (Number(l.end_time.slice(0, 2)) - Number(l.start_time.slice(0, 2)) + 24) % 24 || 24;
    const pa = /PA|urg|noturno|emerg/i.test(l.title);
    const d = {
      shift_type: h >= 24 ? 'Plantão 24h' : h >= 12 ? 'Plantão 12h' : 'Turno', sector: pa ? 'Pronto atendimento' : SECT[l.id % SECT.length],
      team: pa ? '2 médicos por turno, enfermagem e retaguarda de UTI' : 'Recepção e técnico de enfermagem de apoio',
      pay_method: l.id % 3 === 0 ? 'PJ com nota fiscal' : 'PIX', pay_term: TERMS[l.id % TERMS.length],
    };
    if (h >= 12) d.rest = true;
    if (h >= 6) d.meal = true;
    if (l.id % 2 === 0) d.parking = true;
    if (l.profession === 'medico') d.requirements = pa ? ['ACLS', 'Experiência em PA'] : l.id % 4 === 0 ? ['RQE na especialidade'] : [];
    sql.exec('UPDATE listings SET details = ? WHERE id = ?', JSON.stringify(d), l.id);
  }

  // Salas cadastradas no espaço de demonstração, ligadas aos horários já publicados.
  const salas = idOf('salas@demo.com');
  if (salas && !get('SELECT id FROM rooms WHERE space_id = ?', salas)) {
    const room = (name, area, equipment, professions, activities, price, instant, scene, match) => {
      sql.exec('INSERT INTO rooms (space_id, name, area_m2, equipment, professions, activities, rules, price, price_unit, instant) VALUES (?,?,?,?,?,?,?,?,?,?)', salas, name, area, JSON.stringify(equipment), JSON.stringify(professions), activities,
        'Chegue 15 minutos antes. Limpeza de superfícies ao sair. Resíduos no descarte identificado. A recepção anuncia seus pacientes.', price, 'turno', instant ? 1 : 0);
      const rid = get('SELECT last_insert_rowid() AS id').id;
      for (const sc of scene) sql.exec('INSERT INTO space_photos (space_id, data, room_id) VALUES (?,?,?)', salas, `/demo/${sc}.svg`, rid);
      sql.exec(`UPDATE listings SET room_id = ?, details = ? WHERE space_id = ? AND kind = 'sala' AND title LIKE ?`, rid, JSON.stringify({ price_unit: 'turno', cleaning_min: 30, ...(instant ? { instant: true } : {}) }), salas, match);
    };
    room('Sala 3 com maca', 12, ['Maca', 'Pia', 'Ar-condicionado', 'Wi-Fi'], [], 'Consultas e procedimentos não invasivos', 120, true, ['maca-1', 'ampla-1'], 'Sala%maca%');
    room('Consultório odontológico', 16, ['Cadeira odontológica', 'Autoclave', 'Raio-X', 'Pia', 'Ar-condicionado'], ['dentista'], 'Odontologia clínica e procedimentos', 220, false, ['odonto-2', 'recepcao-2'], 'Consultório odontológico%');
    room('Sala de psicologia', 10, ['Poltronas', 'Isolamento acústico', 'Ar-condicionado', 'Wi-Fi'], ['psicologo'], 'Atendimento psicológico individual', 90, true, ['consultorio-3', 'espera-3'], 'Sala de psicologia%');
    room('Sala 5 ampla', 22, ['Maca', 'Mesa e cadeiras', 'Balança de bioimpedância', 'Ar-condicionado'], ['nutricionista', 'fisioterapeuta'], 'Nutrição, fisioterapia e avaliações', 260, false, ['ampla-2', 'maca-2'], 'Sala 5%');
  }

  // Documentos e avisos nas contas de demonstração.
  const plus = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const doc = (uid, type, number, valid) => uid && sql.exec('INSERT INTO documents (user_id, type, number, valid_until) VALUES (?,?,?,?)', uid, type, number, valid);
  const note = (uid, kind, ref, title, body, link) => uid && sql.exec('INSERT OR IGNORE INTO notifications (user_id, kind, ref, title, body, link) VALUES (?,?,?,?,?,?)', uid, kind, ref, title, body, link);
  const ana = idOf('ana@demo.com');
  const carlos = idOf('carlos@demo.com');
  const clinica = idOf('clinica@demo.com');
  if (ana && !get('SELECT id FROM documents WHERE user_id = ?', ana)) {
    doc(ana, 'registro', 'CRM-SP 152.431', null);
    doc(ana, 'curso', 'ACLS (American Heart Association)', plus(21));
    doc(ana, 'certidao', 'Certidão de regularidade do CRM-SP', plus(140));
    doc(ana, 'pix', 'ana.souza@exemplo.com', null);
    doc(carlos, 'registro', 'CRO-SP 98.214', null);
    doc(carlos, 'pix', '(11) 97777-2222', null);
    doc(clinica, 'cnpj', '12.345.678/0001-90', null);
    doc(clinica, 'alvara', 'Alvará de funcionamento 2026', plus(200));
    doc(salas, 'cnpj', '98.765.432/0001-10', null);
    doc(salas, 'vigilancia', 'Licença da Vigilância Sanitária', plus(25));
  }
  const urgent = get("SELECT l.id, l.title FROM listings l WHERE l.kind = 'plantao' AND l.urgent = 1 AND l.status = 'aberta' AND l.profession = 'medico' ORDER BY l.id LIMIT 1");
  if (urgent) note(ana, 'urgente', urgent.id, 'Plantão urgente perto de você', urgent.title, `/v/${urgent.id}`);
  note(ana, 'verificado', 'demo', 'Registro verificado', 'Seu CRM-SP foi conferido. O selo de verificado já aparece no seu perfil.', '/perfil');
  note(clinica, 'interesse', 'demo', 'Novos interessados nas suas vagas', 'Profissionais demonstraram interesse. Veja na sua escala.', '/vagas');
  note(salas, 'match', 'demo', 'Novo pedido de reserva', 'Dr. Carlos Lima pediu o consultório odontológico.', '/matches');
}

// Conteúdo de demonstração da onda 3: histórico pago, critérios de avaliação, equipe fixa, unidades, políticas e um repasse aberto. Roda uma vez por banco.
export function seedRetentionDemo(db) {
  const sql = db.ctx.storage.sql;
  const get = (q, ...a) => sql.exec(q, ...a).toArray()[0];
  if (get("SELECT value FROM settings WHERE key='onda3_demo_v'")?.value === '1') return;
  sql.exec("INSERT OR REPLACE INTO settings (key, value) VALUES ('onda3_demo_v', '1')");
  const idOf = (email) => get('SELECT id FROM users WHERE email = ?', email)?.id;
  const ana = idOf('ana@demo.com');
  const clinica = idOf('clinica@demo.com');
  const salas = idOf('salas@demo.com');
  if (!ana || !clinica) return;
  const last = () => get('SELECT last_insert_rowid() AS id').id;
  const UNITS = ['Matriz', 'Unidade Zona Sul'];
  sql.exec('UPDATE spaces SET policy = ? WHERE user_id = ?', JSON.stringify({ cancel: 'moderada', deposit: 0, units: UNITS }), clinica);
  if (salas) sql.exec('UPDATE spaces SET policy = ? WHERE user_id = ?', JSON.stringify({ cancel: 'moderada', deposit: 100, units: [] }), salas);

  // Colega médico verificado, perto da clínica, para a equipe fixa e para o repasse.
  const colega = get("SELECT u.id FROM users u JOIN professionals p ON p.user_id = u.id WHERE u.is_demo = 1 AND u.verified = 1 AND p.profession = 'medico' AND u.id <> ? ORDER BY u.id LIMIT 1", ana)?.id;
  sql.exec('INSERT OR IGNORE INTO favorites (space_id, pro_id) VALUES (?,?)', clinica, ana);
  if (colega) sql.exec('INSERT OR IGNORE INTO favorites (space_id, pro_id) VALUES (?,?)', clinica, colega);

  const plantao = (title, date, start, end, price, status, unit) => {
    sql.exec("INSERT INTO listings (space_id, kind, title, profession, date, start_time, end_time, price, status, description, details) VALUES (?,'plantao',?,'medico',?,?,?,?,?,?,?)",
      clinica, title, date, start, end, price, status, 'Atendimento de clínica geral com apoio de enfermagem.', JSON.stringify({ unit, shift_type: 'Turno', sector: 'Ambulatório', pay_method: 'PIX', pay_term: 'Em até 7 dias', meal: true }));
    return last();
  };
  const match = (l, p, status, price) => {
    sql.exec("INSERT OR REPLACE INTO likes (listing_id, pro_id, side, value) VALUES (?,?,'pro','like'), (?,?,'space','like')", l, p, l, p);
    sql.exec("INSERT INTO matches (listing_id, pro_id, status, agreed_price, fee_pct, confirmed_at) VALUES (?,?,?,?,15,datetime('now'))", l, p, status, price);
    return last();
  };
  const rate = (m, from, to, stars, criteria, comment) => sql.exec('INSERT OR IGNORE INTO ratings (match_id, from_user, to_user, stars, comment, criteria) VALUES (?,?,?,?,?,?)', m, from, to, stars, comment, JSON.stringify(criteria));

  // Três plantões já realizados: dois pagos em dia e um pago com atraso.
  const past = [[-19, 'Plantão clínico (manhã)', 900, 0, 0], [-11, 'Plantão clínico (tarde)', 950, 1, 0], [-4, 'Ambulatório de clínica geral', 880, 0, 3]];
  past.forEach(([d, title, price, unit, delay], i) => {
    const l = plantao(title, dayPlus(d), i === 1 ? '13:00' : '07:00', i === 1 ? '19:00' : '13:00', price, 'preenchida', UNITS[unit]);
    const m = match(l, ana, 'concluido', price);
    const day = dayPlus(d);
    sql.exec('UPDATE matches SET checkin_at = ?, checkout_at = ?, paid_at = ?, released_at = ? WHERE id = ?', `${day} ${i === 1 ? '15:52' : '09:54'}:00`, `${day} ${i === 1 ? '22:03' : '16:05'}:00`, `${dayPlus(d + delay)} 23:10:00`, `${dayPlus(d + delay)} 23:10:00`, m);
    rate(m, ana, clinica, delay ? 4 : 5, { 'Pagamento em dia': delay ? 3 : 5, Estrutura: 5, Equipe: i === 2 ? 4 : 5 }, i === 0 ? 'Equipe acolhedora e pagamento no prazo combinado.' : null);
    rate(m, clinica, ana, 5, { Pontualidade: 5, Postura: 5, 'Técnica': i === 1 ? 4 : 5 }, i === 0 ? 'Chegou antes do horário e deixou tudo registrado.' : null);
  });

  // Um plantão confirmado da Dra. Ana, para testar check-in, check-out e repasse.
  const l1 = plantao('Plantão clínico (manhã)', dayPlus(3), '07:00', '12:00', 920, 'preenchida', UNITS[0]);
  const m1 = match(l1, ana, 'confirmado', 920);
  sql.exec('INSERT INTO messages (match_id, sender_id, body) VALUES (?,?,?)', m1, clinica, 'Plantão confirmado. Entrada pela recepção principal, procure a enfermeira Carla.');

  // Um colega com plantão confirmado pedindo repasse: aparece para a Dra. Ana em Repasses.
  if (colega) {
    const l2 = plantao('Plantão clínico (tarde)', dayPlus(6), '13:00', '19:00', 980, 'preenchida', UNITS[1]);
    const m2 = match(l2, colega, 'confirmado', 980);
    sql.exec('INSERT INTO handoffs (match_id, from_pro, note) VALUES (?,?,?)', m2, colega, 'Imprevisto familiar. Plantão tranquilo de ambulatório.');
    const hid = last();
    sql.exec('INSERT OR IGNORE INTO notifications (user_id, kind, ref, title, body, link) VALUES (?,?,?,?,?,?)', ana, 'troca', String(hid), 'Um colega quer repassar um plantão', 'Plantão clínico (tarde) · você pode cobrir', '/repasses');
  }
}
