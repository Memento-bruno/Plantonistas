import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, brl, dateBR } from '../api.js';
import { Empty, KindTile } from '../components.jsx';
import Icon from '../icons.jsx';

export const download = (name, text, type) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
export const monthLabel = (ym) => { const t = new Date(ym + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
export const csv = (rows) => '﻿' + rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');

// Arquivo .ics com os compromissos confirmados, para importar no calendário do celular.
function toICS(items) {
  const dt = (iso) => iso.replace(/[-:]/g, '').slice(0, 13) + '00';
  const esc = (t) => String(t || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  const ev = items.map((m) => [
    'BEGIN:VEVENT', `UID:plantonistas-${m.id}@plantonistas`, `DTSTAMP:${dt(new Date().toISOString().slice(0, 16))}Z`,
    `DTSTART;TZID=America/Sao_Paulo:${dt(m.starts_at)}`, `DTEND;TZID=America/Sao_Paulo:${dt(m.ends_at)}`,
    `SUMMARY:${esc(`${m.listing.kind === 'plantao' ? 'Plantão' : 'Sala'}: ${m.listing.title}`)}`,
    `LOCATION:${esc([m.space.name, m.space.address, m.space.city_label].filter(Boolean).join(', '))}`,
    `DESCRIPTION:${esc(m.listing.kind === 'plantao' ? `Você recebe ${brl(m.price.net)}` : `Você paga ${brl(m.price.agreed)}`)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Plantonistas', 'END:VALARM', 'END:VEVENT',
  ].join('\r\n'));
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Plantonistas//PT-BR', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
}

export default function Agenda() {
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  useEffect(() => { api('/matches').then((r) => setItems(r.items)).catch(() => setItems([])); }, []);
  const valid = (items || []).filter((m) => ['confirmado', 'concluido'].includes(m.status));
  const upcoming = valid.filter((m) => !m.ended && m.status === 'confirmado').sort((a, b) => a.starts_at.localeCompare(b.starts_at));

  // Ganhos por mês: o que já caiu, o que falta cair e o que foi gasto com salas.
  const months = {};
  for (const m of valid) {
    const k = m.listing.date.slice(0, 7);
    const o = (months[k] = months[k] || { received: 0, pending: 0, rooms: 0, n: 0, hours: 0 });
    if (m.listing.kind === 'plantao') {
      o.n++;
      o.hours += (new Date(m.ends_at) - new Date(m.starts_at)) / 3600000;
      if (m.payment.status === 'repassado') o.received += m.price.net; else o.pending += m.price.net;
    } else o.rooms += m.price.agreed;
  }
  const keys = Object.keys(months).sort().reverse();
  const exportCsv = () => download('ganhos-plantonistas.csv', csv([
    ['Data', 'Início', 'Fim', 'Tipo', 'Título', 'Local', 'Valor combinado', 'Taxa', 'Líquido', 'Pagamento'],
    ...valid.sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map((m) => [m.listing.date, m.listing.start_time, m.listing.end_time, m.listing.kind === 'plantao' ? 'Plantão' : 'Sala', m.listing.title, m.space.name,
      m.price.agreed.toFixed(2).replace('.', ','), m.price.fee_value.toFixed(2).replace('.', ','), (m.listing.kind === 'plantao' ? m.price.net : -m.price.agreed).toFixed(2).replace('.', ','), m.payment.status]),
  ]), 'text/csv;charset=utf-8');

  return (
    <div className="stack">
      <button className="btn-sm" onClick={() => navigate(-1)}><Icon name="back" size={16} /> Voltar</button>
      <h1 className="display" style={{ marginBottom: 0 }}>Agenda e <b>ganhos</b></h1>

      <div className="section-title"><h2>Próximos compromissos</h2>
        {upcoming.length > 0 && <button className="btn-sm" onClick={() => download('plantonistas.ics', toICS(upcoming), 'text/calendar;charset=utf-8')}><Icon name="calendar" size={15} /> Exportar para o calendário</button>}
      </div>
      {items && upcoming.length === 0 && <Empty icon="calendar" title="Nada confirmado pela frente"><p className="small">Plantões e salas confirmados aparecem aqui e podem ir para o calendário do celular.</p></Empty>}
      <div className="rows">
        {upcoming.map((m) => (
          <Link key={m.id} to={`/matches/${m.id}`} className="rowcard">
            <KindTile kind={m.listing.kind} />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="title clamp2">{m.listing.title}</div>
              <div className="small" style={{ fontWeight: 600 }}>{dateBR(m.listing.date)} · {m.listing.start_time}–{m.listing.end_time}</div>
              <div className="small muted">{m.space.name}</div>
            </div>
            <strong className="small" style={{ color: 'var(--brand-deep)' }}>{m.listing.kind === 'plantao' ? brl(m.price.net) : `− ${brl(m.price.agreed)}`}</strong>
          </Link>
        ))}
      </div>

      <div className="section-title"><h2>Ganhos por mês</h2>{valid.length > 0 && <button className="btn-sm" onClick={exportCsv}><Icon name="file" size={15} /> Baixar planilha</button>}</div>
      {items && keys.length === 0 && <p className="small muted">Seus ganhos aparecem aqui depois do primeiro plantão confirmado.</p>}
      {keys.map((k) => {
        const o = months[k];
        return (
          <div key={k} className="card stack" style={{ gap: 8 }}>
            <div className="row between"><strong>{monthLabel(k)}</strong><span className="small muted">{o.n} {o.n === 1 ? 'plantão' : 'plantões'} · {Math.round(o.hours)} h</span></div>
            <div className="price">
              <div className="line"><span>Recebido</span><span>{brl(o.received)}</span></div>
              <div className="line"><span>A receber</span><span>{brl(o.pending)}</span></div>
              {o.rooms > 0 && <div className="line muted"><span>Gasto com salas</span><span>− {brl(o.rooms)}</span></div>}
              <div className="line total"><span>Resultado do mês</span><span>{brl(o.received + o.pending - o.rooms)}</span></div>
            </div>
          </div>
        );
      })}
      <p className="tiny muted">Valores líquidos, já sem a taxa da plataforma. Os pagamentos desta versão são simulados.</p>
    </div>
  );
}
