import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import { brl, dateBR, km, initials } from './api.js';
import { professionLabel, spaceTypeLabel, priceUnitLabel } from './shared/catalog.js';
import Icon from './icons.jsx';

const TILE = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTR = '&copy; OpenStreetMap';

const pinIcon = (color, glyph, selected) =>
  L.divIcon({
    className: '',
    iconSize: [selected ? 44 : 36, selected ? 44 : 36],
    iconAnchor: [selected ? 22 : 18, selected ? 44 : 36],
    html: `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;">
      <div style="width:100%;height:100%;border-radius:50% 50% 50% 6px;transform:rotate(-45deg);background:${color};box-shadow:0 6px 14px rgba(0,0,0,.25);border:2.5px solid #fff;display:flex;align-items:center;justify-content:center;">
        <div style="transform:rotate(45deg);color:#fff;display:flex">${glyph}</div></div></div>`,
  });
const meIcon = L.divIcon({
  className: '',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  html: '<div style="width:22px;height:22px;border-radius:50%;background:#2f6fd6;border:3px solid #fff;box-shadow:0 0 0 6px rgba(47,111,214,.2)"></div>',
});
export const GLYPH = {
  plantao: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  sala: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4h14v17M3 21h18M15 12h.01"/></svg>',
  urgent: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  pro: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
};
export const PIN_COLOR = { plantao: '#3f8f5f', sala: '#5a6f9c', urgent: '#c84b45', pro: '#3f8f5f', proFar: '#8aa596' };

// Mapa para escolher a localização (clique no mapa ou use o GPS).
export function MapPicker({ lat, lng, radiusKm, onChange }) {
  const el = useRef(null);
  const map = useRef(null);
  const marker = useRef(null);
  const circle = useRef(null);

  useEffect(() => {
    const center = lat != null ? [lat, lng] : [-15.78, -47.93];
    map.current = L.map(el.current, { zoomControl: false }).setView(center, lat != null ? 12 : 4);
    L.tileLayer(TILE, { attribution: ATTR, maxZoom: 19 }).addTo(map.current);
    map.current.on('click', (e) => onChange(e.latlng.lat, e.latlng.lng));
    return () => map.current.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!map.current || lat == null) return;
    if (!marker.current) marker.current = L.marker([lat, lng], { icon: meIcon }).addTo(map.current);
    else marker.current.setLatLng([lat, lng]);
    if (radiusKm) {
      if (!circle.current) circle.current = L.circle([lat, lng], { radius: radiusKm * 1000, color: '#3f8f5f', weight: 1, fillOpacity: 0.08 }).addTo(map.current);
      else circle.current.setLatLng([lat, lng]).setRadius(radiusKm * 1000);
      map.current.fitBounds(circle.current.getBounds(), { maxZoom: 14, animate: false });
    } else map.current.setView([lat, lng], Math.max(map.current.getZoom(), 13), { animate: false });
  }, [lat, lng, radiusKm]);

  return <div ref={el} className="map" />;
}

// Mapa com pinos. points: [{id, lat, lng, kind, label}]
export function MapView({ center, radiusKm, points, selectedId, onSelect, className = 'map' }) {
  const el = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  useEffect(() => {
    const m = L.map(el.current, { zoomControl: false }).setView([center.lat, center.lng], 12);
    L.tileLayer(TILE, { attribution: ATTR, maxZoom: 19 }).addTo(m);
    L.marker([center.lat, center.lng], { icon: meIcon, zIndexOffset: 1000 }).addTo(m).bindTooltip('Você');
    if (radiusKm) {
      const c = L.circle([center.lat, center.lng], { radius: radiusKm * 1000, color: '#3f8f5f', weight: 1, dashArray: '4 6', fillOpacity: 0.04 }).addTo(m);
      m.fitBounds(c.getBounds(), { maxZoom: 14, animate: false });
    }
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => m.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.lat, center.lng, radiusKm]);

  useEffect(() => {
    if (!layer.current) return;
    layer.current.clearLayers();
    points.forEach((p) => {
      if (p.lat == null) return;
      const sel = p.id === selectedId;
      if (p.area) {
        // Profissionais: só a região aproximada, nunca o ponto exato.
        const color = PIN_COLOR[p.kind] || '#3f8f5f';
        const ci = L.circle([p.lat, p.lng], { radius: (p.radiusKm || 2.5) * 1000, color, weight: sel ? 2.5 : 1, fillColor: color, fillOpacity: sel ? 0.32 : 0.14 });
        if (p.label) ci.bindTooltip(p.label, { direction: 'top' });
        if (onSelect) ci.on('click', () => onSelect(p));
        ci.addTo(layer.current);
        return;
      }
      const mk = L.marker([p.lat, p.lng], { icon: pinIcon(PIN_COLOR[p.kind] || '#3f8f5f', GLYPH[p.kind] || GLYPH.plantao, sel), zIndexOffset: sel ? 500 : 0 });
      if (p.label) mk.bindTooltip(p.label, { direction: 'top', offset: [0, -30] });
      if (onSelect) mk.on('click', () => onSelect(p));
      mk.addTo(layer.current);
    });
  }, [points, selectedId, onSelect]);

  return <div ref={el} className={className} />;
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
      {counter ? <div className="line" style={{ color: '#8a5a00' }}><span>Contraproposta do profissional</span><span>{brl(counter)}</span></div> : null}
    </div>
  );
}

export function Stars({ value, onChange }) {
  return (
    <span className="stars">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" className={n <= (value || 0) ? 'on' : ''} onClick={onChange ? () => onChange(n) : undefined} disabled={!onChange} aria-label={`${n} estrelas`}>
          <Icon name="star" size={26} stroke={1.5} style={{ fill: n <= (value || 0) ? 'currentColor' : 'none' }} />
        </button>
      ))}
    </span>
  );
}

export const RatingChip = ({ rating }) =>
  rating?.count ? (
    <span className="chip gray"><Icon name="star" size={13} style={{ fill: 'var(--accent)', color: 'var(--accent)' }} /> {rating.avg.toLocaleString('pt-BR')} ({rating.count})</span>
  ) : (
    <span className="chip gray">Novo</span>
  );

export const VerifiedChip = ({ verified, label = 'Verificado' }) =>
  verified ? <span className="chip ok"><Icon name="shield" size={13} /> {label}</span> : <span className="chip warn"><Icon name="clock" size={13} /> Em análise</span>;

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
            aria-pressed={on}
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

// Tira de datas (próximos N dias). value = 'AAAA-MM-DD' ou null (todas).
export function DateStrip({ value, onChange, days = 14, counts, allowAll }) {
  const list = [];
  const base = new Date();
  for (let i = 0; i < days; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const iso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    list.push({ iso, w: i === 0 ? 'Hoje' : d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''), d: d.getDate() });
  }
  return (
    <div className="datestrip">
      {allowAll && (
        <button type="button" className={'dateitem' + (!value ? ' on' : '')} onClick={() => onChange(null)}>
          <span className="w">Todas</span><span className="d"><Icon name="calendar" size={18} /></span><span className="dot none" />
        </button>
      )}
      {list.map((x) => (
        <button type="button" key={x.iso} className={'dateitem' + ((Array.isArray(value) ? value.includes(x.iso) : value === x.iso) ? ' on' : '')} aria-pressed={Array.isArray(value) ? value.includes(x.iso) : value === x.iso} onClick={() => onChange(x.iso)}>
          <span className="w">{x.w}</span>
          <span className="d">{x.d}</span>
          <span className={'dot' + (counts && counts[x.iso] ? '' : ' none')} />
        </button>
      ))}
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
    // Se o cartão continuar na tela (ex.: termo da sala não aceito), ele volta ao lugar.
    setTimeout(() => { onSwipe(dir); setLeaving(null); setDx(0); }, 220);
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
  const style = { transform: `translateX(${x}px) rotate(${x / 18}deg)`, transition: start.current === null ? 'transform 0.22s ease-out' : 'none' };
  return (
    <div ref={ref} className="swipe-card" style={style} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className="stamp like" style={{ opacity: Math.max(0, Math.min(1, x / 110)) }}>Interesse</div>
      <div className="stamp nope" style={{ opacity: Math.max(0, Math.min(1, -x / 110)) }}>Passar</div>
      {children}
    </div>
  );
}

// Galeria horizontal de fotos do local; tocar amplia.
export function PhotoStrip({ photos }) {
  const [zoom, setZoom] = useState(null);
  if (!photos?.length) return null;
  return (
    <>
      <div className="photostrip">
        {photos.map((src, i) => (
          <button type="button" key={src} className="photo" onClick={(e) => { e.stopPropagation(); setZoom(i); }} aria-label={`Ampliar foto ${i + 1}`}>
            <img src={src} alt={`Foto ${i + 1} do local`} loading="lazy" draggable="false" />
          </button>
        ))}
      </div>
      {zoom !== null && createPortal(
        <div className="overlay lightbox" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); setZoom(null); }}>
          <img src={photos[zoom]} alt="Foto do local ampliada" />
          {photos.length > 1 && (
            <div className="row lightbox-nav" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="icon-btn" aria-label="Foto anterior" onClick={() => setZoom((zoom + photos.length - 1) % photos.length)}><Icon name="back" size={18} /></button>
              <span className="small">{zoom + 1} de {photos.length}</span>
              <button type="button" className="icon-btn" aria-label="Próxima foto" onClick={() => setZoom((zoom + 1) % photos.length)}><Icon name="chevron" size={18} /></button>
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}

// Reduz a imagem no aparelho antes de enviar (lado maior de 1280 px, JPEG).
export function shrinkImage(file, max = 1280, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k);
      cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      resolve(cv.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não foi possível ler essa imagem.')); };
    img.src = url;
  });
}

// Ficha da vaga: o que o profissional precisa saber antes de aceitar.
export function ListingSheet({ l }) {
  const d = l.details || {};
  const r = l.room;
  const rows = [];
  if (l.kind === 'plantao') {
    if (d.shift_type) rows.push(['Tipo', d.shift_type]);
    if (d.sector) rows.push(['Setor', d.sector]);
    if (d.team) rows.push(['Equipe', d.team]);
    if (d.pay_term || d.pay_method) rows.push(['Pagamento', [d.pay_method, d.pay_term].filter(Boolean).join(' · ')]);
  } else {
    if (r) rows.push(['Sala', `${r.name}${r.area_m2 ? ` · ${r.area_m2} m²` : ''}`]);
    rows.push(['Preço', `${brl(l.price)} ${priceUnitLabel(d.price_unit)}`]);
    if (r?.professions?.length) rows.push(['Aceita', r.professions.map(professionLabel).join(', ')]);
    if (r?.activities) rows.push(['Atividades', r.activities]);
    if (d.cleaning_min) rows.push(['Limpeza', `${d.cleaning_min} min entre turnos`]);
  }
  const perks = l.kind === 'plantao' ? [d.rest && 'Sala de descanso', d.meal && 'Alimentação', d.parking && 'Estacionamento'].filter(Boolean) : [d.instant && 'Reserva instantânea para verificados'].filter(Boolean);
  const reqs = d.requirements || [];
  const equip = r?.equipment || [];
  if (!rows.length && !perks.length && !reqs.length && !equip.length && !r?.rules) return null;
  return (
    <div className="sheetbox">
      <div className="k">{l.kind === 'plantao' ? 'Ficha do plantão' : 'Ficha da sala'}</div>
      {rows.length > 0 && <dl className="kv">{rows.map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>}
      {(perks.length > 0 || equip.length > 0) && <div className="chips">{[...perks, ...equip].map((x) => <span key={x} className="chip ok">{x}</span>)}</div>}
      {reqs.length > 0 && <div><div className="tiny muted" style={{ margin: '4px 0' }}>Exigências</div><div className="chips">{reqs.map((x) => <span key={x} className="chip warn">{x}</span>)}</div></div>}
      {r?.rules && <p className="small" style={{ margin: 0 }}><span className="muted">Regras da casa: </span>{r.rules}</p>}
    </div>
  );
}

export function ListingCardContent({ l, feePct }) {
  const cover = l.space?.photos?.[0];
  const heroClass = 'hero' + (l.kind === 'sala' ? ' sala' : '') + (l.urgent ? ' urgent' : '') + (cover ? ' has-photo' : '');
  const youGet = l.kind === 'plantao' ? l.pro_receives : l.price;
  return (
    <>
      <div className={heroClass}>
        {cover && <img className="hero-photo" src={cover} alt="" draggable="false" />}
        <div className="row wrap" style={{ gap: 6 }}>
          <span className="chip glass">{l.kind === 'plantao' ? 'Plantão' : 'Sala'}</span>
          {l.urgent && <span className="chip glass"><Icon name="bolt" size={13} /> Urgente</span>}
          {l.space_interested && <span className="chip glass"><Icon name="heart" size={13} /> Interessada em você</span>}
          {l.below_min && <span className="chip glass">Abaixo do seu mínimo</span>}
          {l.conflict && <span className="chip glass">Choque de horário</span>}
          {l.from_team && <span className="chip glass"><Icon name="star" size={13} /> Equipe fixa</span>}
        </div>
        <h2>{l.title}</h2>
        <div className="sub">{l.space?.name} · {spaceTypeLabel(l.space?.space_type)}</div>
        <div className="meta">
          <span><Icon name="pin" size={15} /> {km(l.distance_km)}</span>
          <span><Icon name="calendar" size={15} /> {dateBR(l.date)}</span>
          <span><Icon name="clock" size={15} /> {l.start_time}–{l.end_time}</span>
        </div>
      </div>
      <div className="body stack">
        <div className="row between">
          <div>
            <div className="tiny muted">{l.kind === 'plantao' ? 'Você recebe' : `Você paga ${priceUnitLabel(l.details?.price_unit)}`}</div>
            <div className="bigprice">{brl(youGet)}</div>
          </div>
          <div className="row" style={{ gap: 6 }}><RatingChip rating={l.space?.rating} /></div>
        </div>
        <div className="statgrid">
          <div><div className="k">Profissão</div><div className="v">{professionLabel(l.profession)}</div></div>
          <div><div className="k">{l.kind === 'plantao' ? 'Especialidade' : 'Duração'}</div><div className="v">{l.kind === 'plantao' ? l.specialty || 'Qualquer' : `${l.start_time}–${l.end_time}`}</div></div>
          <div><div className="k">{l.kind === 'plantao' ? 'Agendados' : 'Espaço'}</div><div className="v">{l.kind === 'plantao' ? (l.patients ? `${l.patients} pac.` : '—') : spaceTypeLabel(l.space?.space_type)}</div></div>
        </div>
        {l.long_shift && <div className="notice small"><strong>Atenção à jornada:</strong> {l.long_shift}</div>}
        <ListingSheet l={l} />
        {l.space?.photos?.length > 0 && (
          <div>
            <div className="tiny muted" style={{ marginBottom: 6 }}>Fotos do local</div>
            <PhotoStrip photos={l.space.photos} />
          </div>
        )}
        <PriceBox kind={l.kind} price={l.price} feePct={feePct} perspective="pro" />
        {l.description && <p className="small">{l.description}</p>}
        {l.kind === 'sala' && !l.room && l.space?.structure?.length > 0 && (
          <div className="chips">{l.space.structure.map((s) => <span key={s} className="chip gray">{s}</span>)}</div>
        )}
        {l.space && (
          <div className="aboutspace">
            <div className="k">Sobre {l.kind === 'plantao' ? 'a clínica' : 'o espaço'}</div>
            <div className="v">{l.space.name}</div>
            <div className="small muted row" style={{ gap: 5 }}><Icon name="pin" size={14} /> {l.space.city_label || 'Região não informada'} · {km(l.distance_km)} de você</div>
            {l.space.description && <p className="small" style={{ margin: '6px 0 0' }}>{l.space.description}</p>}
            <div className="chips" style={{ marginTop: 8 }}>
              {l.kind === 'plantao' && <PayRepChip rep={l.space.pay_rep} />}
              {l.kind === 'sala' && <span className="chip gray">Cancelamento {CANCEL_POLICY[l.space.policy?.cancel || 'moderada'][0].toLowerCase()}</span>}
              {l.kind === 'sala' && l.space.policy?.deposit > 0 && <span className="chip gray">Caução {brl(l.space.policy.deposit)}</span>}
            </div>
            <CriteriaList rating={l.space.rating} />
          </div>
        )}
        <div className="row small muted" style={{ gap: 6 }}>
          <VerifiedChip verified={l.space?.verified} label="Espaço verificado" />
          <span>Endereço e contato liberados após o match.</span>
        </div>
      </div>
    </>
  );
}

export function ProCardContent({ p, listing, feePct }) {
  return (
    <>
      <div className="hero">
        <div className="row wrap" style={{ gap: 6 }}>
          {p.pro_interested && <span className="chip glass"><Icon name="heart" size={13} /> Curtiu sua vaga</span>}
          {p.counter_offer ? <span className="chip glass">Contraproposta {brl(p.counter_offer)}</span> : null}
          {p.verified ? <span className="chip glass"><Icon name="shield" size={13} /> Registro verificado</span> : <span className="chip glass">Registro em análise</span>}
        </div>
        <div className="row" style={{ marginTop: 12, gap: 12 }}>
          <div className="avatar lg" style={{ background: 'rgba(255,255,255,.22)' }}>{initials(p.name)}</div>
          <div className="grow">
            <h2 style={{ margin: 0 }}>{p.name}</h2>
            <div className="sub">{professionLabel(p.profession)} · {p.council} {p.reg_number}/{p.reg_uf}</div>
          </div>
        </div>
        <div className="meta">
          <span><Icon name="pin" size={15} /> ≈ {km(p.distance_km)} do seu espaço</span>
        </div>
      </div>
      <div className="body stack">
        <div className="chips">{p.specialties.map((s) => <span key={s} className="chip">{s}</span>)}</div>
        {p.bio && <p className="small">{p.bio}</p>}
        <div className="statgrid">
          <div><div className="k">Mínimo</div><div className="v">{brl(p.min_rate)}</div></div>
          <div><div className="k">Raio</div><div className="v">{p.radius_km} km</div></div>
          <div><div className="k">Avaliação</div><div className="v">{p.rating?.count ? p.rating.avg.toLocaleString('pt-BR') : 'Novo'}</div></div>
        </div>
        <dl className="kv">
          {p.education && <><dt>Formação</dt><dd>{p.education}</dd></>}
          {p.experience && <><dt>Experiência</dt><dd>{p.experience}</dd></>}
          {p.procedures && <><dt>Procedimentos</dt><dd>{p.procedures}</dd></>}
          <dt>Disponível</dt><dd>{p.available_days.join(', ') || '—'} · {p.available_shifts.join(', ') || '—'}</dd>
        </dl>
        {listing?.kind === 'plantao' && <PriceBox kind="plantao" price={listing.price} feePct={feePct} perspective="space" counter={p.counter_offer} />}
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

export function Avatar({ name, space, lg, sm }) {
  return <div className={'avatar' + (space ? ' space' : '') + (lg ? ' lg' : '') + (sm ? ' sm' : '')}>{initials(name)}</div>;
}

export function KindTile({ kind, urgent, size = 20 }) {
  return (
    <div className={'tile' + (urgent ? ' urgent' : kind === 'sala' ? ' sala' : '')}>
      <Icon name={urgent ? 'bolt' : kind === 'sala' ? 'door' : 'steth'} size={size} />
    </div>
  );
}

export function Empty({ icon = 'search', title, children }) {
  return (
    <div className="empty card">
      <div className="big"><Icon name={icon} size={28} /></div>
      <p style={{ color: 'var(--ink)', fontWeight: 600 }}>{title}</p>
      {children}
    </div>
  );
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

// Resumo antes de se comprometer com um plantão urgente.
export function UrgentConfirm({ l, onClose, onConfirm, busy }) {
  return (
    <Modal onClose={onClose}>
      <div className="stack">
        <div className="row" style={{ gap: 10 }}><KindTile kind="plantao" urgent /><h2 style={{ margin: 0 }}>Aceitar este plantão?</h2></div>
        <p className="small muted" style={{ margin: 0 }}>Ao aceitar, o plantão fica confirmado na hora no seu nome, sem esperar a clínica.</p>
        <dl className="kv">
          <dt>Plantão</dt><dd>{l.title}</dd>
          <dt>Clínica</dt><dd>{l.space?.name}</dd>
          <dt>Quando</dt><dd>{dateBR(l.date)}, {l.start_time}–{l.end_time}</dd>
          <dt>Região</dt><dd>{l.space?.city_label || 'Informada após aceitar'} · {km(l.distance_km)}</dd>
          <dt>Você recebe</dt><dd><strong>{brl(l.pro_receives)}</strong> (clínica paga {brl(l.price)})</dd>
        </dl>
        {l.conflict && <div className="error small">{l.conflict}</div>}
        {l.long_shift && <div className="notice small"><strong>Atenção à jornada:</strong> {l.long_shift}</div>}
        <p className="small muted" style={{ margin: 0 }}>Se precisar cancelar depois, avise com antecedência e informe o motivo: a vaga volta como urgente para outro profissional.</p>
        <div className="row">
          <button className="grow" onClick={onClose}>Voltar</button>
          <button className="grow btn-dark" disabled={busy || !!l.conflict} onClick={onConfirm}><Icon name="bolt" size={18} /> {busy ? 'Confirmando…' : 'Aceitar plantão'}</button>
        </div>
      </div>
    </Modal>
  );
}

// Confirmação com motivo obrigatório (cancelamentos).
export function ReasonModal({ title, text, confirmLabel, options = [], onClose, onConfirm }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = reason.trim().length >= 3;
  return (
    <Modal onClose={onClose}>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (!ok) return; setBusy(true); await onConfirm(reason.trim()); setBusy(false); }}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        <p className="small muted" style={{ margin: 0 }}>{text}</p>
        {options.length > 0 && (
          <div className="chips">
            {options.map((o) => <button type="button" key={o} className={'chip chip-toggle' + (reason === o ? ' on' : '')} aria-pressed={reason === o} onClick={() => setReason(o)}>{o}</button>)}
          </div>
        )}
        <label className="field">Motivo (a outra parte vai ver)
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} required placeholder="Explique em poucas palavras" />
        </label>
        <div className="row">
          <button type="button" className="grow" onClick={onClose}>Voltar</button>
          <button className="grow btn-danger" disabled={!ok || busy}>{busy ? 'Cancelando…' : confirmLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

// Política de cancelamento das salas: rótulo e regra em uma frase.
export const CANCEL_POLICY = {
  flexivel: ['Flexível', 'Cancelamento sem custo até 2 horas antes do horário.'],
  moderada: ['Moderada', 'Cancelamento sem custo até 24 horas antes. Depois disso, cobra-se metade do valor.'],
  rigida: ['Rígida', 'Cancelamento sem custo até 72 horas antes. Depois disso, cobra-se o valor inteiro.'],
};

// Reputação de pagamento do espaço: plantões pagos em dia.
export function PayRepChip({ rep }) {
  if (!rep || !rep.count) return <span className="chip gray">Sem histórico de pagamento</span>;
  const cls = rep.on_time_pct >= 90 ? 'ok' : rep.on_time_pct >= 60 ? 'warn' : 'urgent';
  return <span className={'chip ' + cls} title={`${rep.count} plantões realizados`}><Icon name="money" size={13} /> Paga em dia {rep.on_time_pct}%{rep.avg_delay_days > 0 ? ` · atraso médio ${String(rep.avg_delay_days).replace('.', ',')} d` : ''}</span>;
}

// Médias por critério e comentários recentes de uma avaliação.
export function CriteriaList({ rating }) {
  const crit = Object.entries(rating?.criteria || {});
  const comments = rating?.comments || [];
  if (!crit.length && !comments.length) return null;
  return (
    <div className="stack" style={{ gap: 6, marginTop: 8 }}>
      {crit.length > 0 && <div className="chips">{crit.map(([k, v]) => <span key={k} className="chip gray">{k} {String(v).replace('.', ',')}</span>)}</div>}
      {comments.map((c, i) => <p key={i} className="small muted" style={{ margin: 0 }}>“{c.comment}” <span className="tiny">({c.stars}★)</span></p>)}
    </div>
  );
}

// Termo de cessão de uso: o profissional aceita as regras da sala antes de pedir a reserva.
export function TermsModal({ l, onClose, onConfirm }) {
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const pol = l.space?.policy || {};
  const [label, rule] = CANCEL_POLICY[pol.cancel || 'moderada'];
  const d = l.details || {};
  return (
    <Modal onClose={onClose}>
      <div className="stack">
        <div className="row" style={{ gap: 10 }}><KindTile kind="sala" /><h2 style={{ margin: 0 }}>{d.instant ? 'Reservar esta sala?' : 'Pedir reserva desta sala?'}</h2></div>
        <dl className="kv">
          <dt>Sala</dt><dd>{l.room?.name || l.title}</dd>
          <dt>Quando</dt><dd>{dateBR(l.date)}, {l.start_time}–{l.end_time}</dd>
          <dt>Você paga</dt><dd><strong>{brl(l.price)}</strong> {priceUnitLabel(d.price_unit)}</dd>
          {pol.deposit > 0 && <><dt>Caução</dt><dd>{brl(pol.deposit)}, devolvida após a vistoria de saída</dd></>}
          <dt>Cancelamento</dt><dd>{label}. {rule}</dd>
        </dl>
        {l.room?.rules && <div className="sheetbox"><div className="k">Regras da casa</div><p className="small" style={{ margin: 0 }}>{l.room.rules}</p></div>}
        <div className="sheetbox">
          <div className="k">Termo de cessão de uso</div>
          <p className="small" style={{ margin: 0 }}>A reserva é uma cessão temporária do espaço, sem vínculo de emprego ou locação contínua. Você responde pelos seus atendimentos, pelo descarte correto dos resíduos e por devolver a sala como recebeu. Danos podem ser descontados da caução.</p>
        </div>
        <label className="row small" style={{ gap: 8, alignItems: 'flex-start' }}>
          <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} style={{ width: 'auto', marginTop: 3 }} />
          <span>Li e aceito o termo de cessão de uso, as regras da sala e a política de cancelamento.</span>
        </label>
        <div className="row">
          <button className="grow" onClick={onClose}>Voltar</button>
          <button className="grow btn-dark" disabled={!ok || busy} onClick={async () => { setBusy(true); await onConfirm(); setBusy(false); }}>{d.instant ? 'Reservar agora' : 'Pedir reserva'}</button>
        </div>
      </div>
    </Modal>
  );
}
