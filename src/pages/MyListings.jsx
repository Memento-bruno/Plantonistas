import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Empty } from '../components.jsx';
import { ListingRow } from './Home.jsx';
import Icon from '../icons.jsx';
import { useApp } from '../App.jsx';

const GROUPS = [['aberta', 'Abertas'], ['preenchida', 'Preenchidas'], ['cancelada', 'Canceladas']];
const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const WEEK = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

// Calendário do mês: o que está coberto, o que está aberto e o que é urgente.
function MonthCalendar({ items, day, onDay }) {
  const [offset, setOffset] = useState(0);
  const first = new Date();
  first.setDate(1);
  first.setMonth(first.getMonth() + offset);
  const month = first.getMonth();
  const cells = [];
  const start = new Date(first);
  start.setDate(1 - first.getDay());
  for (let i = 0; i < 42; i++) { const d = new Date(start); d.setDate(start.getDate() + i); cells.push(d); }
  const byDay = useMemo(() => items.reduce((m, l) => { if (l.status !== 'cancelada') (m[l.date] = m[l.date] || []).push(l); return m; }, {}), [items]);
  const today = iso(new Date());
  const inMonth = items.filter((l) => l.status !== 'cancelada' && l.date.slice(0, 7) === iso(first).slice(0, 7));
  const covered = inMonth.filter((l) => l.status === 'preenchida').length;
  return (
    <div className="card stack">
      <div className="row between">
        <button className="icon-btn" aria-label="Mês anterior" onClick={() => setOffset(offset - 1)}><Icon name="back" size={18} /></button>
        <div className="center">
          <div style={{ fontWeight: 600 }}>{first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, (ch) => ch.toUpperCase())}</div>
          <div className="tiny muted">{covered} {covered === 1 ? 'coberto' : 'cobertos'} · {inMonth.length - covered} em aberto</div>
        </div>
        <button className="icon-btn" aria-label="Próximo mês" onClick={() => setOffset(offset + 1)}><Icon name="chevron" size={18} /></button>
      </div>
      <div className="cal">
        {WEEK.map((w, i) => <div key={i} className="cal-w">{w}</div>)}
        {cells.slice(0, cells[35].getMonth() === month ? 42 : 35).map((d) => {
          const k = iso(d);
          const ls = byDay[k] || [];
          const open = ls.filter((l) => l.status === 'aberta');
          const cls = 'cal-d' + (d.getMonth() !== month ? ' out' : '') + (k === today ? ' today' : '') + (k === day ? ' on' : '');
          return (
            <button key={k} type="button" className={cls} onClick={() => onDay(k === day ? null : k)} aria-pressed={k === day} aria-label={`${d.getDate()}: ${ls.length - open.length} cobertos, ${open.length} em aberto`}>
              <span>{d.getDate()}</span>
              <span className="cal-dots">
                {ls.some((l) => l.status === 'preenchida') && <i className="ok" />}
                {open.some((l) => !l.urgent) && <i className="open" />}
                {open.some((l) => l.urgent) && <i className="urgent" />}
              </span>
            </button>
          );
        })}
      </div>
      <div className="row wrap tiny muted" style={{ gap: 12 }}>
        <span className="row" style={{ gap: 5 }}><i className="cal-key ok" /> Coberto</span>
        <span className="row" style={{ gap: 5 }}><i className="cal-key open" /> Em aberto</span>
        <span className="row" style={{ gap: 5 }}><i className="cal-key urgent" /> Urgente em aberto</span>
      </div>
    </div>
  );
}

export default function MyListings() {
  const { me } = useApp();
  const isRooms = me.profile?.space_type === 'sala_avulsa';
  const [items, setItems] = useState(null);
  const [tab, setTab] = useState('aberta');
  const [view, setView] = useState('cal');
  const [day, setDay] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api('/my/listings').then((r) => setItems(r.items)).catch((e) => setError(e.message)); }, []);
  const shown = (items || []).filter((l) => (view === 'cal' ? (day ? l.date === day : l.status !== 'cancelada' && l.date >= iso(new Date())) : l.status === tab));

  return (
    <div className="stack">
      <div className="row between">
        <h1 className="display" style={{ margin: 0 }}>{isRooms ? <>Minhas <b>salas</b></> : <>Minha <b>escala</b></>}</h1>
        <Link to="/vagas/nova" className="btn btn-dark btn-sm"><Icon name="plus" size={16} /> Publicar</Link>
      </div>
      <div className="row wrap" style={{ gap: 8 }}>
        <div className="seg grow">
          <button className={view === 'cal' ? 'on' : ''} aria-pressed={view === 'cal'} onClick={() => setView('cal')}><Icon name="calendar" size={16} /> Calendário</button>
          <button className={view === 'list' ? 'on' : ''} aria-pressed={view === 'list'} onClick={() => setView('list')}><Icon name="list" size={16} /> Lista</button>
        </div>
        <Link to="/salas" className="btn btn-sm"><Icon name="door" size={16} /> Cadastro de salas</Link>
      </div>
      {error && <div className="error">{error}</div>}

      {view === 'cal' && items && <MonthCalendar items={items} day={day} onDay={setDay} />}
      {view === 'cal' && <div className="section-title"><h2>{day ? new Date(day + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Próximos'}</h2>{day && <Link to={`/vagas/nova`} className="small">Publicar</Link>}</div>}
      {view === 'list' && (
        <div className="pills">
          {GROUPS.map(([id, label]) => (
            <button key={id} className={'pill' + (tab === id ? ' on' : '')} aria-pressed={tab === id} onClick={() => setTab(id)}>
              {label} {items ? `(${items.filter((l) => l.status === id).length})` : ''}
            </button>
          ))}
        </div>
      )}
      {items && shown.length === 0 && (
        <Empty icon="file" title={view === 'cal' && day ? 'Nada neste dia' : 'Nada por aqui'}>
          {(view === 'cal' || tab === 'aberta') && <Link to="/vagas/nova" className="btn btn-primary" style={{ marginTop: 8 }}>{isRooms ? 'Publicar horário de sala' : 'Publicar plantão ou sala'}</Link>}
        </Empty>
      )}
      <div className="rows">
        {shown.map((l) => (
          <ListingRow
            key={l.id}
            l={l}
            to={`/vagas/${l.id}`}
            right={
              <span className="row wrap" style={{ gap: 6 }}>
                {view === 'cal' && <span className={'chip ' + (l.status === 'preenchida' ? 'ok' : l.status === 'cancelada' ? 'gray' : l.urgent ? 'urgent' : 'warn')}>{l.status === 'preenchida' ? 'Coberto' : l.status === 'cancelada' ? 'Cancelado' : 'Em aberto'}</span>}
                {l.interested > 0 && l.status === 'aberta' && <span className="chip ok">{l.interested} {l.interested === 1 ? 'interessado' : 'interessados'}</span>}
                {l.matches > 0 && view === 'list' && <span className="chip">{l.matches} {l.matches === 1 ? 'conversa' : 'conversas'}</span>}
              </span>
            }
          />
        ))}
      </div>
    </div>
  );
}
