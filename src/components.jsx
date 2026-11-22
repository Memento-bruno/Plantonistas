import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { brl, dateBR, km, initials } from './api.js';
import { professionLabel, spaceTypeLabel } from './shared/catalog.js';

const TILE = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTR = '&copy; OpenStreetMap';

// Mapa para escolher a localização (clique no mapa ou use o GPS).
export function MapPicker({ lat, lng, radiusKm, onChange }) {
  const el = useRef(null);
  const map = useRef(null);
  const marker = useRef(null);
  const circle = useRef(null);

  useEffect(() => {
    const center = lat != null ? [lat, lng] : [-15.78, -47.93];
    map.current = L.map(el.current, { attributionControl: true }).setView(center, lat != null ? 12 : 4);
    L.tileLayer(TILE, { attribution: ATTR, maxZoom: 19 }).addTo(map.current);
    map.current.on('click', (e) => onChange(e.latlng.lat, e.latlng.lng));
    return () => map.current.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!map.current) return;
    if (lat == null) return;
    if (!marker.current) {
      marker.current = L.circleMarker([lat, lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#0f766e', fillOpacity: 1 }).addTo(map.current);
    } else marker.current.setLatLng([lat, lng]);
    if (radiusKm) {
      if (!circle.current) circle.current = L.circle([lat, lng], { radius: radiusKm * 1000, color: '#0f766e', weight: 1, fillOpacity: 0.08 }).addTo(map.current);
      else circle.current.setLatLng([lat, lng]).setRadius(radiusKm * 1000);
      map.current.fitBounds(circle.current.getBounds(), { maxZoom: 14, animate: false });
    } else map.current.setView([lat, lng], Math.max(map.current.getZoom(), 13), { animate: false });
  }, [lat, lng, radiusKm]);

  return <div ref={el} className="map" />;
}

// Mapa com pontos (vagas ou profissionais).
export function MapView({ center, radiusKm, points, onSelect, tall }) {
  const el = useRef(null);
  useEffect(() => {
    const m = L.map(el.current).setView([center.lat, center.lng], 12);
    L.tileLayer(TILE, { attribution: ATTR, maxZoom: 19 }).addTo(m);
    L.circleMarker([center.lat, center.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).addTo(m).bindTooltip('Você');
    let bounds = null;
    if (radiusKm) {
      const c = L.circle([center.lat, center.lng], { radius: radiusKm * 1000, color: '#2563eb', weight: 1, fillOpacity: 0.05 }).addTo(m);
      bounds = c.getBounds();
    }
    points.forEach((p) => {
      if (p.lat == null) return;
      const mk = L.circleMarker([p.lat, p.lng], { radius: 9, color: '#fff', weight: 2, fillColor: p.color || '#0f766e', fillOpacity: 1 }).addTo(m);
      mk.bindTooltip(p.label);
      if (onSelect) mk.on('click', () => onSelect(p));
    });
    if (bounds) m.fitBounds(bounds, { maxZoom: 14, animate: false });
    return () => m.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.lat, center.lng, radiusKm, points.length]);
  return <div ref={el} className={'map' + (tall ? ' tall' : '')} />;
}

export function PriceBox({ kind, price, feePct, perspective, counter }) {
  const fee = Math.round(price * feePct) / 100;
  const net = Math.round((price - fee) * 100) / 100;
  if (kind === 'sala') {
    return (
      <div className="price">
        <div className="line"><span>Preço do turno</span><span>{brl(price)}</span></div>
        <div className="line muted"><span>Taxa da plataforma ({feePct}%, paga pelo locador)</span><span>− {brl(fee)}</span></div>
        <div className="line total"><span>{perspective === 'space' ? 'Você recebe' : 'Você paga'}</span><span>{brl(perspective === 'space' ? net : price)}</span></div>
      </div>
    );
  }
  return (
    <div className="price">
      <div className="line"><span>{perspective === 'space' ? 'Você paga' : 'Clínica paga'}</span><span>{brl(price)}</span></div>
      <div className="line muted"><span>Taxa da plataforma ({feePct}%)</span><span>− {brl(fee)}</span></div>
      <div className="line total"><span>{perspective === 'space' ? 'Profissional recebe' : 'Você recebe'}</span><span>{brl(net)}</span></div>
      {counter ? <div className="line" style={{ color: '#92400e' }}><span>Contraproposta do profissional</span><span>{brl(counter)}</span></div> : null}
    </div>
  );
}

export function Stars({ value, onChange, size }) {
  return (
    <span className="stars" style={size ? { fontSize: size } : null}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" className={n <= (value || 0) ? 'on' : ''} onClick={onChange ? () => onChange(n) : undefined} disabled={!onChange}>★</button>
      ))}
    </span>
  );
}

export const RatingChip = ({ rating }) =>
  rating?.count ? <span className="chip gray">★ {rating.avg.toLocaleString('pt-BR')} ({rating.count})</span> : <span className="chip gray">Novo</span>;

export function ChipSelect({ options, value, onChange, multi = true }) {
  const set = new Set(multi ? value || [] : [value]);
  return (
    <div className="chips">
      {options.map((o) => {
        const id = typeof o === 'string' ? o : o.id;
        const label = typeof o === 'string' ? o : o.label;
        const on = set.has(id);
        return (
          <button
            type="button"
            key={id}
            className={'chip chip-toggle' + (on ? ' on' : '')}
            onClick={() => {
              if (!multi) return onChange(id);
              const next = new Set(set);
              on ? next.delete(id) : next.add(id);
              onChange([...next]);
            }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

// Cartão arrastável estilo Tinder. Direita = interesse, esquerda = passar.
export function SwipeCard({ children, onSwipe, disabled }) {
  const ref = useRef(null);
  const start = useRef(null);
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState(null);

  const fling = (dir) => {
    setLeaving(dir);
    setTimeout(() => onSwipe(dir), 220);
  };

  const down = (e) => {
    if (disabled || e.target.closest('button, a, input, textarea')) return;
    start.current = e.clientX;
    ref.current.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => {
    if (start.current === null) return;
    setDx(e.clientX - start.current);
  };
  const up = () => {
    if (start.current === null) return;
    start.current = null;
    if (dx > 110) fling('like');
    else if (dx < -110) fling('pass');
    else setDx(0);
  };

  const x = leaving === 'like' ? 600 : leaving === 'pass' ? -600 : dx;
  const style = {
    transform: `translateX(${x}px) rotate(${x / 18}deg)`,
    transition: start.current === null ? 'transform 0.22s ease-out' : 'none',
  };
  return (
    <div ref={ref} className="swipe-card" style={style} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className="stamp like" style={{ opacity: Math.max(0, Math.min(1, x / 110)) }}>Interesse</div>
      <div className="stamp nope" style={{ opacity: Math.max(0, Math.min(1, -x / 110)) }}>Passar</div>
      {typeof children === 'function' ? children(fling) : children}
    </div>
  );
}

export function ListingCardContent({ l, feePct }) {
  const heroClass = 'hero' + (l.kind === 'sala' ? ' sala' : '') + (l.urgent ? ' urgent' : '');
  return (
    <>
      <div className={heroClass}>
        <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
          {l.urgent && <span className="chip urgent">⚡ Urgente</span>}
          {l.space_interested && <span className="chip ok">💚 Interessada em você</span>}
          {l.below_min && <span className="chip warn">Abaixo do seu mínimo</span>}
        </div>
        <h2 style={{ color: '#fff' }}>{l.title}</h2>
        <div style={{ opacity: 0.95 }}>{l.space?.name} · {spaceTypeLabel(l.space?.space_type)}</div>
        <div style={{ opacity: 0.9, fontSize: '0.9rem' }}>📍 {km(l.distance_km)} de você</div>
      </div>
      <div className="body stack">
        <dl className="kv">
          <dt>Quando</dt><dd>{dateBR(l.date)} · {l.start_time}–{l.end_time}</dd>
          <dt>Profissão</dt><dd>{professionLabel(l.profession)}</dd>
          {l.specialty && <><dt>Especialidade</dt><dd>{l.specialty}</dd></>}
          {l.patients ? <><dt>Agendados</dt><dd>{l.patients} pacientes</dd></> : null}
        </dl>
        <PriceBox kind={l.kind} price={l.price} feePct={feePct} perspective="pro" />
        {l.description && <p>{l.description}</p>}
        {l.space?.structure?.length > 0 && (
          <div>
            <div className="small muted">Estrutura</div>
            <div className="chips">{l.space.structure.map((s) => <span key={s} className="chip gray">{s}</span>)}</div>
          </div>
        )}
        <div className="row small muted"><RatingChip rating={l.space?.rating} /> {l.space?.verified ? '✔ Espaço verificado' : 'Verificação pendente'}</div>
        <p className="small muted">Endereço exato e contato liberados após o match.</p>
      </div>
    </>
  );
}

export function ProCardContent({ p, listing, feePct }) {
  return (
    <>
      <div className="hero">
        <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
          {p.pro_interested && <span className="chip ok">💚 Curtiu sua vaga</span>}
          {p.counter_offer ? <span className="chip warn">Contraproposta {brl(p.counter_offer)}</span> : null}
          {p.verified ? <span className="chip ok">✔ Registro verificado</span> : <span className="chip warn">Registro em análise</span>}
        </div>
        <div className="row">
          <div className="avatar" style={{ background: '#ffffff33' }}>{initials(p.name)}</div>
          <div>
            <h2 style={{ color: '#fff', margin: 0 }}>{p.name}</h2>
            <div>{professionLabel(p.profession)} · {p.council} {p.reg_number}/{p.reg_uf}</div>
            <div style={{ fontSize: '0.9rem', opacity: 0.9 }}>📍 {km(p.distance_km)} do seu espaço</div>
          </div>
        </div>
      </div>
      <div className="body stack">
        <div className="chips">{p.specialties.map((s) => <span key={s} className="chip">{s}</span>)}</div>
        {p.bio && <p>{p.bio}</p>}
        <dl className="kv">
          {p.education && <><dt>Formação</dt><dd>{p.education}</dd></>}
          {p.experience && <><dt>Experiência</dt><dd>{p.experience}</dd></>}
          {p.procedures && <><dt>Procedimentos</dt><dd>{p.procedures}</dd></>}
          {listing?.kind === 'plantao' && <><dt>Mínimo desejado</dt><dd>{brl(p.min_rate)}</dd></>}
          <dt>Disponível</dt><dd>{p.available_days.join(', ') || '—'} · {p.available_shifts.join(', ') || '—'}</dd>
        </dl>
        {listing?.kind === 'plantao' && <PriceBox kind="plantao" price={listing.price} feePct={feePct} perspective="space" counter={p.counter_offer} />}
        <div className="row"><RatingChip rating={p.rating} /></div>
      </div>
    </>
  );
}

export function Modal({ children, onClose }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

export function Avatar({ name, space, lg }) {
  return <div className={'avatar' + (space ? ' space' : '') + (lg ? ' lg' : '')}>{initials(name)}</div>;
}

export function useGeolocation() {
  const [state, setState] = useState({ loading: false, error: null });
  const locate = () =>
    new Promise((resolve) => {
      if (!navigator.geolocation) {
        setState({ loading: false, error: 'Seu navegador não permite localização.' });
        return resolve(null);
      }
      setState({ loading: true, error: null });
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setState({ loading: false, error: null });
          resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        },
        () => {
          setState({ loading: false, error: 'Não foi possível obter sua localização. Toque no mapa para marcar.' });
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000 },
      );
    });
  return { ...state, locate };
}
