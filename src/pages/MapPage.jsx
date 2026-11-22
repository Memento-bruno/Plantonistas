import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, brl, dateBR, km } from '../api.js';
import { useApp } from '../App.jsx';
import { professionLabel } from '../shared/catalog.js';
import { MapView, Avatar, RatingChip, VerifiedChip, KindTile, Modal, ListingCardContent, UrgentConfirm, TermsModal } from '../components.jsx';
import Icon from '../icons.jsx';

export default function MapPage() {
  const { me } = useApp();
  return me.user.role === 'pro' ? <ProMap /> : <SpaceMap />;
}

const FILTERS = [['tudo', 'Tudo'], ['plantao', 'Plantões'], ['sala', 'Salas'], ['urgente', 'Urgentes']];
const Dot = ({ c }) => <span style={{ width: 10, height: 10, borderRadius: '50%', background: c, display: 'inline-block' }} />;

// Mantém o cartão selecionado visível na lista/carrossel.
function useScrollToSelected(selId) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current?.querySelector(`[data-id="${selId}"]`);
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [selId]);
  return ref;
}

function ProMap() {
  const { me, toast } = useApp();
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const [filter, setFilter] = useState('tudo');
  const [selId, setSelId] = useState(null);
  const [detailId, setDetailId] = useState(null);

  useEffect(() => {
    Promise.all([api('/feed?kind=plantao'), api('/feed?kind=sala')])
      .then(([a, b]) => setItems([...a.items, ...b.items].sort((x, y) => x.distance_km - y.distance_km)))
      .catch(() => setItems([]));
  }, []);

  const key = (l) => `${l.kind}${l.id}`;
  const shown = useMemo(() => (items || []).filter((l) => (filter === 'tudo' ? true : filter === 'urgente' ? l.urgent : l.kind === filter)), [items, filter]);
  const sel = shown.find((l) => key(l) === selId) || shown[0];
  const points = useMemo(() => shown.map((l) => ({ id: key(l), lat: l.space.lat, lng: l.space.lng, kind: l.urgent ? 'urgent' : l.kind, label: l.space.name })), [shown]);
  const open = useCallback((id) => { setSelId(id); setDetailId(id); }, []);
  const onSelect = useCallback((p) => open(p.id), [open]);
  const detail = detailId ? shown.find((l) => key(l) === detailId) : null;
  const listRef = useScrollToSelected(sel ? key(sel) : null);

  const drop = (l) => setItems((xs) => xs.filter((x) => key(x) !== key(l)));
  const decline = async (l) => {
    drop(l);
    await api(`/listings/${l.id}/swipe`, { method: 'POST', body: { value: 'pass' } }).catch(() => {});
  };
  const [urgentFor, setUrgentFor] = useState(null);
  const [accepting, setAccepting] = useState(false);
  const acceptUrgent = async (l) => {
    setAccepting(true);
    try {
      const r = await api(`/listings/${l.id}/accept-urgent`, { method: 'POST' });
      toast('Plantão confirmado! Você foi o primeiro a aceitar.');
      navigate(`/matches/${r.match_id}`);
    } catch (e) {
      toast(e.message);
      setUrgentFor(null);
    } finally {
      setAccepting(false);
    }
  };
  const [termsFor, setTermsFor] = useState(null);
  const accept = async (l, accepted) => {
    try {
      if (l.urgent) return setUrgentFor(l);
      if (l.kind === 'sala' && !accepted) return setTermsFor(l);
      const r = await api(`/listings/${l.id}/swipe`, { method: 'POST', body: { value: 'like', accept_terms: accepted || undefined } });
      drop(l);
      if (r.request) {
        toast(r.instant ? 'Reserva confirmada na hora!' : 'Pedido de reserva enviado. O locador vai aprovar.');
        if (r.instant) navigate(`/matches/${r.match_id}`);
      } else if (r.match_id) {
        toast('Deu match! O chat está liberado.');
        navigate(`/matches/${r.match_id}`);
      } else toast('Interesse enviado. Se o espaço também curtir, vira match.');
    } catch (e) {
      toast(e.message);
    }
  };

  return (
    <div className="wide mappage">
      <div className="map-head">
        <h1 style={{ margin: 0 }}>Mapa de oportunidades</h1>
        <div className="pills">
          {FILTERS.map(([id, label]) => (
            <button key={id} className={'pill' + (filter === id ? ' on' : '')} onClick={() => { setFilter(id); setSelId(null); }}>{label}</button>
          ))}
        </div>
      </div>
      {!items && <div className="empty">Carregando mapa…</div>}
      {items && (
        <div className="mapsplit">
          <div className="mapcards" ref={listRef}>
            {shown.length === 0 && (
              <div className="mapcard on center">
                <p style={{ fontWeight: 600 }}>Nada para mostrar aqui</p>
                <p className="small muted">Tente outro filtro ou aumente seu raio no perfil.</p>
              </div>
            )}
            {shown.map((l) => (
              <div key={key(l)} data-id={key(l)} className={'mapcard' + (sel && key(sel) === key(l) ? ' on' : '')} role="button" tabIndex={0} onClick={() => open(key(l))} onKeyDown={(e) => { if (e.key === 'Enter') open(key(l)); }}>
                <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
                  {l.space.photos?.[0] ? <img className="thumb" src={l.space.photos[0]} alt="" loading="lazy" /> : <KindTile kind={l.kind} urgent={l.urgent} />}
                  <div className="grow">
                    <div className="tiny ellipsis" style={{ color: l.urgent ? 'var(--danger)' : 'var(--brand)', fontWeight: 600 }}>
                      {l.urgent ? 'Urgente · ' : ''}{l.kind === 'plantao' ? 'Plantão' : 'Sala'} · {dateBR(l.date)} · {l.start_time}–{l.end_time}
                    </div>
                    <div className="title ellipsis">{l.title}</div>
                    <div className="small muted ellipsis">{l.space.name}</div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '1.1rem', letterSpacing: '-0.02em' }}>{brl(l.kind === 'plantao' ? l.pro_receives : l.price)}</div>
                    <div className="tiny muted">{l.kind === 'plantao' ? 'você recebe' : 'por turno'} · {km(l.distance_km)}</div>
                  </div>
                </div>
                <div className="row mapcard-actions">
                  <button className="btn-sm wide-only" onClick={(e) => { e.stopPropagation(); open(key(l)); }}>Detalhes</button>
                  <button className="btn-sm" onClick={(e) => { e.stopPropagation(); decline(l); }}>Recusar</button>
                  <button className={'btn-sm grow ' + (l.urgent ? 'btn-dark' : 'btn-primary')} onClick={(e) => { e.stopPropagation(); accept(l); }}>
                    {l.urgent ? <><Icon name="bolt" size={16} /> Aceitar agora</> : <><Icon name="heart" size={16} /> {l.kind === 'sala' ? 'Pedir reserva' : 'Tenho interesse'}</>}
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="mapbox">
            <MapView className="map" center={{ lat: me.profile.lat, lng: me.profile.lng }} radiusKm={me.profile.radius_km} points={points} selectedId={sel ? key(sel) : null} onSelect={onSelect} />
            <div className="maplegend">
              <span className="row" style={{ gap: 5 }}><Dot c="#3f8f5f" /> Plantão</span>
              <span className="row" style={{ gap: 5 }}><Dot c="#5a6f9c" /> Sala</span>
              <span className="row" style={{ gap: 5 }}><Dot c="#c84b45" /> Urgente</span>
              <span className="row" style={{ gap: 5 }}><Dot c="#2f6fd6" /> Você</span>
            </div>
          </div>
        </div>
      )}
      {termsFor && <TermsModal l={termsFor} onClose={() => setTermsFor(null)} onConfirm={async () => { const l = termsFor; setTermsFor(null); await accept(l, true); }} />}
      {urgentFor && <UrgentConfirm l={urgentFor} busy={accepting} onClose={() => setUrgentFor(null)} onConfirm={() => acceptUrgent(urgentFor)} />}
      {detail && (
        <Modal onClose={() => setDetailId(null)}>
          <div className="swipe-card" style={{ position: 'relative', maxHeight: '66vh', boxShadow: 'none' }}>
            <ListingCardContent l={detail} feePct={me.fee_pct} />
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button onClick={() => { setDetailId(null); decline(detail); }}>Recusar</button>
            <button className={'grow ' + (detail.urgent ? 'btn-dark' : 'btn-primary')} onClick={() => { setDetailId(null); accept(detail); }}>
              {detail.urgent ? <><Icon name="bolt" size={18} /> Aceitar agora</> : <><Icon name="heart" size={18} /> {detail.kind === 'sala' ? 'Pedir reserva' : 'Tenho interesse'}</>}
            </button>
          </div>
          <button className="btn-ghost" style={{ width: '100%', marginTop: 6 }} onClick={() => setDetailId(null)}>Fechar</button>
        </Modal>
      )}
    </div>
  );
}

function SpaceMap() {
  const { me } = useApp();
  const isRooms = me.profile.space_type === 'sala_avulsa';
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('todos');
  const [selId, setSelId] = useState(null);
  useEffect(() => { api('/nearby-pros').then(setData).catch(() => setData({ items: [] })); }, []);

  const professions = useMemo(() => [...new Set((data?.items || []).map((p) => p.profession))], [data]);
  const shown = useMemo(() => (data?.items || []).filter((p) => filter === 'todos' || p.profession === filter), [data, filter]);
  const sel = shown.find((p) => p.id === selId) || shown[0];
  const points = useMemo(() => shown.map((p) => ({ id: p.id, lat: p.region?.lat, lng: p.region?.lng, radiusKm: p.region?.radius_km, area: true, kind: p.reaches_you ? 'pro' : 'proFar', label: p.name })), [shown]);
  const onSelect = useCallback((p) => setSelId(p.id), []);
  const listRef = useScrollToSelected(sel?.id);

  return (
    <div className="wide mappage">
      <div className="map-head">
        <h1 style={{ margin: 0 }}>Profissionais por perto</h1>
        <div className="pills">
          <button className={'pill' + (filter === 'todos' ? ' on' : '')} onClick={() => setFilter('todos')}>Todos</button>
          {professions.map((p) => (
            <button key={p} className={'pill' + (filter === p ? ' on' : '')} onClick={() => { setFilter(p); setSelId(null); }}>{professionLabel(p)}</button>
          ))}
        </div>
      </div>
      {!data && <div className="empty">Carregando mapa…</div>}
      {data && (
        <div className="mapsplit">
          <div className="mapcards" ref={listRef}>
            {shown.length === 0 && <div className="mapcard on center"><p style={{ fontWeight: 600 }}>Nenhum profissional por perto ainda</p></div>}
            {shown.map((p) => (
              <div key={p.id} data-id={p.id} className={'mapcard' + (sel?.id === p.id ? ' on' : '')} onClick={() => setSelId(p.id)}>
                <div className="row" style={{ gap: 12 }}>
                  <Avatar name={p.name} />
                  <div className="grow">
                    <div className="title ellipsis">{p.name}</div>
                    <div className="small muted ellipsis">{professionLabel(p.profession)} · {p.specialties.slice(0, 2).join(', ')}</div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>≈ {km(p.distance_km)}</div>
                    <div className="tiny muted">região</div>
                  </div>
                </div>
                <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
                  <VerifiedChip verified={p.verified} />
                  <RatingChip rating={p.rating} />
                  <span className={'chip ' + (p.reaches_you ? 'ok' : 'gray')}>{p.reaches_you ? 'Atende sua região' : `Raio de ${p.radius_km} km`}</span>
                  {!isRooms && <span className="chip gray">Mín. {brl(p.min_rate)}</span>}
                </div>
                <div className="row mapcard-actions">
                  <Link to={`/profissional/${p.id}`} className="btn btn-sm btn-dark grow" onClick={(e) => e.stopPropagation()}><Icon name="file" size={16} /> Ver currículo</Link>
                </div>
              </div>
            ))}
          </div>
          <div className="mapbox">
            <MapView className="map" center={{ lat: me.profile.lat, lng: me.profile.lng }} radiusKm={data.km} points={points} selectedId={sel?.id} onSelect={onSelect} />
            <div className="maplegend">Cada círculo é a região do profissional, nunca o endereço.</div>
          </div>
        </div>
      )}
    </div>
  );
}
