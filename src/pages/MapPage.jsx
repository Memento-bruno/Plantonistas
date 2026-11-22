import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, brl, dateBR, km } from '../api.js';
import { useApp } from '../App.jsx';
import { professionLabel, spaceTypeLabel } from '../shared/catalog.js';
import { MapView, Avatar, RatingChip, VerifiedChip, Empty } from '../components.jsx';
import Icon from '../icons.jsx';

export default function MapPage() {
  const { me } = useApp();
  return me.user.role === 'pro' ? <ProMap /> : <SpaceMap />;
}

const FILTERS = [['tudo', 'Tudo'], ['plantao', 'Plantões'], ['sala', 'Salas'], ['urgente', 'Urgentes']];

function ProMap() {
  const { me, toast } = useApp();
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const [filter, setFilter] = useState('tudo');
  const [selId, setSelId] = useState(null);

  useEffect(() => {
    Promise.all([api('/feed?kind=plantao'), api('/feed?kind=sala')])
      .then(([a, b]) => setItems([...a.items, ...b.items]))
      .catch(() => setItems([]));
  }, []);

  const shown = useMemo(() => (items || []).filter((l) =>
    filter === 'tudo' ? true : filter === 'urgente' ? l.urgent : l.kind === filter), [items, filter]);
  const key = (l) => `${l.kind}${l.id}`;
  const sel = shown.find((l) => key(l) === selId) || shown[0];
  const points = useMemo(() => shown.map((l) => ({ id: key(l), lat: l.space.lat, lng: l.space.lng, kind: l.urgent ? 'urgent' : l.kind, label: l.space.name })), [shown]);
  const onSelect = useCallback((p) => setSelId(p.id), []);

  const drop = (l) => setItems((xs) => xs.filter((x) => key(x) !== key(l)));
  const decline = async (l) => {
    drop(l);
    await api(`/listings/${l.id}/swipe`, { method: 'POST', body: { value: 'pass' } }).catch(() => {});
  };
  const accept = async (l) => {
    try {
      if (l.urgent) {
        const r = await api(`/listings/${l.id}/accept-urgent`, { method: 'POST' });
        toast('Plantão confirmado! Você foi o primeiro a aceitar.');
        return navigate(`/matches/${r.match_id}`);
      }
      const r = await api(`/listings/${l.id}/swipe`, { method: 'POST', body: { value: 'like' } });
      drop(l);
      if (r.match_id) {
        toast('Deu match! O chat está liberado.');
        navigate(`/matches/${r.match_id}`);
      } else toast('Interesse enviado. Se o espaço também curtir, vira match.');
    } catch (e) {
      toast(e.message);
    }
  };

  return (
    <div className="stack">
      <h1 style={{ margin: 0 }}>Mapa de oportunidades</h1>
      <div className="pills">
        {FILTERS.map(([id, label]) => (
          <button key={id} className={'pill' + (filter === id ? ' on' : '')} onClick={() => { setFilter(id); setSelId(null); }}>{label}</button>
        ))}
      </div>
      {!items && <div className="empty">Carregando mapa…</div>}
      {items && (
        <div className="mapwrap">
          <MapView className="map" center={{ lat: me.profile.lat, lng: me.profile.lng }} radiusKm={me.profile.radius_km} points={points} selectedId={sel ? key(sel) : null} onSelect={onSelect} />
          {sel && (
            <>
              <button className="btn-sm map-decline" onClick={() => decline(sel)}>Recusar</button>
              <div className="sheet">
                <div className="grab" />
                <div className="row between">
                  <div>
                    <div className="bigprice">{brl(sel.kind === 'plantao' ? sel.pro_receives : sel.price)}</div>
                    <div className="small muted">{sel.kind === 'plantao' ? 'você recebe' : 'você paga pelo turno'}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 600, fontSize: '1.2rem' }}>{km(sel.distance_km)}</div>
                    <div className="small muted">{sel.start_time}–{sel.end_time}</div>
                  </div>
                </div>
                <div style={{ margin: '10px 0 12px' }}>
                  <div className="small" style={{ color: sel.urgent ? 'var(--danger)' : 'var(--brand)', fontWeight: 600 }}>
                    {sel.urgent ? 'Urgente · ' : ''}{sel.kind === 'plantao' ? 'Plantão' : 'Sala'} · {dateBR(sel.date)}
                  </div>
                  <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sel.title}</div>
                  <div className="small muted row" style={{ gap: 4 }}><Icon name="building" size={14} /> {sel.space.name} · {spaceTypeLabel(sel.space.space_type)}</div>
                </div>
                <button className={(sel.urgent ? 'btn-dark' : 'btn-primary') + ' btn-block btn-lg'} onClick={() => accept(sel)}>
                  {sel.urgent ? <><Icon name="bolt" /> Aceitar agora</> : <><Icon name="heart" /> Tenho interesse</>}
                </button>
              </div>
            </>
          )}
          {shown.length === 0 && (
            <div className="sheet center">
              <div className="grab" />
              <p style={{ fontWeight: 600 }}>Nada para mostrar aqui</p>
              <p className="small muted">Tente outro filtro ou aumente seu raio no perfil.</p>
            </div>
          )}
        </div>
      )}
      <div className="row small muted" style={{ gap: 14, justifyContent: 'center' }}>
        <span className="row" style={{ gap: 5 }}><Dot c="#3f8f5f" /> Plantão</span>
        <span className="row" style={{ gap: 5 }}><Dot c="#5a6f9c" /> Sala</span>
        <span className="row" style={{ gap: 5 }}><Dot c="#c84b45" /> Urgente</span>
        <span className="row" style={{ gap: 5 }}><Dot c="#2f6fd6" /> Você</span>
      </div>
    </div>
  );
}

const Dot = ({ c }) => <span style={{ width: 10, height: 10, borderRadius: '50%', background: c, display: 'inline-block' }} />;

function SpaceMap() {
  const { me } = useApp();
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('todos');
  const [selId, setSelId] = useState(null);
  useEffect(() => { api('/nearby-pros').then(setData).catch(() => setData({ items: [] })); }, []);

  const professions = useMemo(() => [...new Set((data?.items || []).map((p) => p.profession))], [data]);
  const shown = useMemo(() => (data?.items || []).filter((p) => filter === 'todos' || p.profession === filter), [data, filter]);
  const sel = shown.find((p) => p.id === selId) || shown[0];
  const points = useMemo(() => shown.map((p) => ({ id: p.id, lat: p.region?.lat, lng: p.region?.lng, radiusKm: p.region?.radius_km, area: true, kind: p.reaches_you ? 'pro' : 'proFar', label: p.name })), [shown]);
  const onSelect = useCallback((p) => setSelId(p.id), []);

  return (
    <div className="stack">
      <h1 style={{ margin: 0 }}>Profissionais por perto</h1>
      <div className="pills">
        <button className={'pill' + (filter === 'todos' ? ' on' : '')} onClick={() => setFilter('todos')}>Todos</button>
        {professions.map((p) => (
          <button key={p} className={'pill' + (filter === p ? ' on' : '')} onClick={() => { setFilter(p); setSelId(null); }}>{professionLabel(p)}</button>
        ))}
      </div>
      {!data && <div className="empty">Carregando mapa…</div>}
      {data && shown.length === 0 && <Empty icon="users" title="Nenhum profissional cadastrado por perto ainda" />}
      {data && shown.length > 0 && (
        <div className="mapwrap">
          <MapView className="map" center={{ lat: me.profile.lat, lng: me.profile.lng }} radiusKm={data.km} points={points} selectedId={sel?.id} onSelect={onSelect} />
          {sel && (
            <div className="sheet">
              <div className="grab" />
              <div className="row" style={{ gap: 12 }}>
                <Avatar name={sel.name} />
                <div className="grow">
                  <div style={{ fontWeight: 600 }}>{sel.name}</div>
                  <div className="small muted">{professionLabel(sel.profession)} · {sel.specialties.slice(0, 2).join(', ')}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 600, fontSize: '1.15rem' }}>≈ {km(sel.distance_km)}</div>
                  <div className="tiny muted">região</div>
                </div>
              </div>
              <div className="row wrap" style={{ gap: 6, margin: '12px 0' }}>
                <VerifiedChip verified={sel.verified} />
                <RatingChip rating={sel.rating} />
                <span className={'chip ' + (sel.reaches_you ? 'ok' : 'gray')}>{sel.reaches_you ? 'Atende sua região' : `Raio de ${sel.radius_km} km`}</span>
                <span className="chip gray">Mín. {brl(sel.min_rate)}</span>
              </div>
              <Link to={`/profissional/${sel.id}`} className="btn btn-dark btn-block btn-lg"><Icon name="file" /> Ver currículo</Link>
            </div>
          )}
        </div>
      )}
      <p className="small muted center">Cada círculo é a região onde o profissional está, não o endereço. A localização exata nunca é mostrada.</p>
    </div>
  );
}
