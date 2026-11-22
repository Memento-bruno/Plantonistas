// Utilitários: senha, tokens e distância.
const enc = new TextEncoder();
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export function randomHex(bytes = 16) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return toHex(a);
}

export async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 10000 },
    key,
    256,
  );
  return toHex(bits);
}

// Distância em km entre dois pontos (fórmula de haversine).
export function distanceKm(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some((v) => v === null || v === undefined)) return null;
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export const parseJSON = (s, fallback = []) => {
  try {
    return s ? JSON.parse(s) : fallback;
  } catch {
    return fallback;
  }
};

export const today = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10); // data em Brasília

// Horário de Brasília (UTC−3, sem horário de verão) como "AAAA-MM-DDTHH:MM".
export const nowBR = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 16);

// Início e fim de uma vaga como "AAAA-MM-DDTHH:MM"; fim menor ou igual ao início vira o dia seguinte.
export function span(l) {
  const start = `${l.date}T${l.start_time}`;
  let endDate = l.date;
  if (l.end_time <= l.start_time) {
    const d = new Date(`${l.date}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    endDate = d.toISOString().slice(0, 10);
  }
  return [start, `${endDate}T${l.end_time}`];
}
export const hasEnded = (l) => nowBR() >= span(l)[1];
export const overlaps = (a, b) => { const [s1, e1] = span(a); const [s2, e2] = span(b); return s1 < e2 && s2 < e1; };

const DAY_NAMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const dayOf = (date) => DAY_NAMES[new Date(`${date}T12:00:00Z`).getUTCDay()];
export const shiftOf = (time) => { const h = Number(String(time).slice(0, 2)); return h < 6 ? 'Madrugada' : h < 12 ? 'Manhã' : h < 18 ? 'Tarde' : 'Noite'; };
