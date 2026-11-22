import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, brl, dateBR } from '../api.js';
import { useApp } from '../App.jsx';
import { Empty } from '../components.jsx';
import Icon from '../icons.jsx';
import { download, csv, monthLabel } from './Agenda.jsx';

const shift = (ym, n) => { const d = new Date(ym + '-15T12:00:00'); d.setMonth(d.getMonth() + n); return d.toLocaleDateString('sv').slice(0, 7); };
const sumBy = (rows, keyOf, valOf) => Object.entries(rows.reduce((acc, r) => { const k = keyOf(r); acc[k] = (acc[k] || 0) + valOf(r); return acc; }, {})).sort((a, b) => b[1] - a[1]);

// Clínica: quanto custou a escala do mês, por unidade e por profissional.
// Locador: receita líquida, ocupação por sala e próximas reservas.
export default function Report() {
  const { me } = useApp();
  const navigate = useNavigate();
  const isRooms = me.profile.space_type === 'sala_avulsa';
  const [ym, setYm] = useState(new Date().toLocaleDateString('sv').slice(0, 7));
  const [matches, setMatches] = useState(null);
  const [listings, setListings] = useState([]);
  useEffect(() => {
    api('/matches').then((r) => setMatches(r.items)).catch(() => setMatches([]));
    api('/my/listings').then((r) => setListings(r.items)).catch(() => {});
  }, []);
  const rows = (matches || []).filter((m) => ['confirmado', 'concluido'].includes(m.status) && m.listing.date.startsWith(ym)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const plant = rows.filter((m) => m.listing.kind === 'plantao');
  const salas = rows.filter((m) => m.listing.kind === 'sala');
  const cost = plant.reduce((s, m) => s + m.price.agreed, 0);
  const revenue = salas.reduce((s, m) => s + m.price.net, 0);
  const unpaid = plant.filter((m) => ['pendente', 'atrasado'].includes(m.payment.status)).reduce((s, m) => s + m.price.agreed, 0);
  const hours = plant.reduce((s, m) => s + (new Date(m.ends_at) - new Date(m.starts_at)) / 3600000, 0);
  const noShows = (matches || []).filter((m) => m.no_show && m.listing.date.startsWith(ym)).length;
  const monthListings = listings.filter((l) => l.date.startsWith(ym) && l.status !== 'cancelada');
  const salaListings = monthListings.filter((l) => l.kind === 'sala');
  const filled = salaListings.filter((l) => l.status === 'preenchida').length;
  const byRoom = Object.entries(salaListings.reduce((acc, l) => { const k = l.room?.name || l.title; acc[k] = acc[k] || [0, 0]; acc[k][0] += l.status === 'preenchida' ? 1 : 0; acc[k][1]++; return acc; }, {}));
  const today = new Date().toLocaleDateString('sv');
  const next = (matches || []).filter((m) => m.listing.kind === 'sala' && m.status === 'confirmado' && m.listing.date >= today).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 5);
  const money = (v) => v.toFixed(2).replace('.', ',');
  const exportCsv = () => download(`relatorio-${ym}.csv`, csv([
    ['Data', 'Início', 'Fim', 'Tipo', 'Título', 'Unidade', 'Profissional', 'Registro', 'Valor combinado', 'Taxa da plataforma', 'Líquido', 'Pagamento', 'Check-in', 'Check-out'],
    ...rows.map((m) => [m.listing.date, m.listing.start_time, m.listing.end_time, m.listing.kind === 'plantao' ? 'Plantão' : 'Sala', m.listing.title, m.listing.details?.unit || '', m.pro.name,
      `${m.pro.council} ${m.pro.reg_number}/${m.pro.reg_uf}`, money(m.price.agreed), money(m.price.fee_value), money(m.price.net), m.payment.status, m.checkin_at || '', m.checkout_at || '']),
  ]), 'text/csv;charset=utf-8');

  return (
    <div className="stack">
      <button className="btn-sm" onClick={() => navigate(-1)}><Icon name="back" size={16} /> Voltar</button>
      <h1 className="display" style={{ marginBottom: 0 }}>Relatório <b>financeiro</b></h1>
      <div className="row between">
        <button className="btn-sm" onClick={() => setYm(shift(ym, -1))} aria-label="Mês anterior"><Icon name="back" size={16} /></button>
        <strong>{monthLabel(ym)}</strong>
        <button className="btn-sm" onClick={() => setYm(shift(ym, 1))} aria-label="Próximo mês" style={{ transform: 'scaleX(-1)' }}><Icon name="back" size={16} /></button>
      </div>

      <div className="stats">
        {(!isRooms || plant.length > 0) && <div className="stat"><div className="l"><Icon name="money" size={15} /> Custo com plantões</div><div className="v">{brl(cost)}</div><div className="tiny muted">{plant.length} plantões · {Math.round(hours)} h</div></div>}
        {(!isRooms || plant.length > 0) && <div className="stat"><div className="l"><Icon name="clock" size={15} /> A pagar</div><div className="v">{brl(unpaid)}</div><div className="tiny muted">{noShows ? `${noShows} ${noShows === 1 ? 'falta' : 'faltas'} no mês` : 'sem faltas no mês'}</div></div>}
        {(isRooms || salaListings.length > 0) && <div className="stat"><div className="l"><Icon name="money" size={15} /> Receita com salas</div><div className="v">{brl(revenue)}</div><div className="tiny muted">líquida, {salas.length} reservas</div></div>}
        {(isRooms || salaListings.length > 0) && <div className="stat"><div className="l"><Icon name="door" size={15} /> Ocupação</div><div className="v">{salaListings.length ? Math.round((filled / salaListings.length) * 100) : 0}%</div><div className="tiny muted">{filled} de {salaListings.length} horários</div></div>}
      </div>

      {byRoom.length > 0 && (
        <div className="card stack" style={{ gap: 10 }}>
          <h3 style={{ margin: 0 }}>Ocupação por sala</h3>
          {byRoom.map(([name, [f, t]]) => (
            <div key={name}>
              <div className="row between small"><span>{name}</span><span className="muted">{f} de {t} · {Math.round((f / t) * 100)}%</span></div>
              <div className="bar"><div style={{ width: `${(f / t) * 100}%` }} /></div>
            </div>
          ))}
        </div>
      )}
      {next.length > 0 && (
        <div className="card stack" style={{ gap: 8 }}>
          <h3 style={{ margin: 0 }}>Próximas reservas</h3>
          {next.map((m) => <Link key={m.id} to={`/matches/${m.id}`} className="row between small" style={{ textDecoration: 'none', color: 'inherit' }}><span>{dateBR(m.listing.date)} · {m.listing.start_time}–{m.listing.end_time} · {m.pro.name}</span><strong>{brl(m.price.net)}</strong></Link>)}
        </div>
      )}
      {plant.length > 0 && (
        <div className="card stack" style={{ gap: 8 }}>
          <h3 style={{ margin: 0 }}>Custo por unidade</h3>
          {sumBy(plant, (m) => m.listing.details?.unit || 'Sem unidade', (m) => m.price.agreed).map(([k, v]) => <div key={k} className="row between small"><span>{k}</span><strong>{brl(v)}</strong></div>)}
          <h3 style={{ margin: '8px 0 0' }}>Custo por profissional</h3>
          {sumBy(plant, (m) => m.pro.name, (m) => m.price.agreed).map(([k, v]) => <div key={k} className="row between small"><span>{k}</span><strong>{brl(v)}</strong></div>)}
        </div>
      )}

      {matches && rows.length === 0 && <Empty icon="file" title="Nada confirmado neste mês"><p className="small">Plantões e reservas confirmados entram no relatório do mês em que acontecem.</p></Empty>}
      {rows.length > 0 && (
        <div className="card stack" style={{ gap: 8 }}>
          <div className="row between"><h3 style={{ margin: 0 }}>Lançamentos</h3><button className="btn-sm" onClick={exportCsv}><Icon name="file" size={15} /> Baixar planilha</button></div>
          {rows.map((m) => (
            <Link key={m.id} to={`/matches/${m.id}`} className="row between small" style={{ textDecoration: 'none', color: 'inherit', gap: 10 }}>
              <span style={{ minWidth: 0 }}>{dateBR(m.listing.date)} · {m.pro.name}<span className="muted"> · {m.listing.title}</span></span>
              <strong style={{ whiteSpace: 'nowrap' }}>{m.listing.kind === 'plantao' ? `− ${brl(m.price.agreed)}` : brl(m.price.net)}</strong>
            </Link>
          ))}
        </div>
      )}
      <p className="tiny muted">A planilha traz registro profissional, valores, taxa e horários de check-in. Nota fiscal e RPA ainda não são emitidos pelo app.</p>
    </div>
  );
}
