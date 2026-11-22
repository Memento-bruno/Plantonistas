import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, brl, dateBR, km } from '../api.js';
import { useApp } from '../App.jsx';
import { professionLabel, spaceTypeLabel } from '../shared/catalog.js';
import { Avatar, KindTile, MapView, Empty } from '../components.jsx';
import Icon from '../icons.jsx';

export default function Home() {
  const { me } = useApp();
  return me.user.role === 'pro' ? <ProHome /> : <SpaceHome />;
}

const firstName = (n) => n.replace(/^(Dra?\.)\s*/, '').split(' ')[0];

function Greeting({ sub }) {
  const { me } = useApp();
  return (
    <div className="row" style={{ gap: 12, marginTop: 4 }}>
      <Avatar name={me.user.name} space={me.user.role === 'space'} />
      <div className="grow">
        <div className="small muted">Olá,</div>
        <div style={{ fontWeight: 600 }}>{me.user.role === 'pro' ? firstName(me.user.name) : me.user.name}</div>
      </div>
      <span className="chip gray">{sub}</span>
    </div>
  );
}

export function ListingRow({ l, onClick, to, right }) {
  const inner = (
    <>
      <KindTile kind={l.kind} urgent={l.urgent} />
      <div className="grow">
        <div className="title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.title}</div>
        <div className="small muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {l.space ? `${l.space.name} · ` : ''}{dateBR(l.date)} · {l.start_time}{l.distance_km != null ? ` · ${km(l.distance_km)}` : ''}
        </div>
      </div>
      {right !== undefined ? right : <strong className="small" style={{ color: 'var(--brand-deep)' }}>{brl(l.kind === 'plantao' ? l.pro_receives ?? l.price : l.price)}</strong>}
      <span className="chev"><Icon name="chevron" size={16} /></span>
    </>
  );
  return to ? <Link to={to} className="rowcard">{inner}</Link> : <div className="rowcard" onClick={onClick}>{inner}</div>;
}

function ProHome() {
  const { me, toast } = useApp();
  const navigate = useNavigate();
  const [plantoes, setPlantoes] = useState(null);
  const [salas, setSalas] = useState(null);
  const [matches, setMatches] = useState([]);

  const load = () => {
    api('/feed?kind=plantao').then((r) => setPlantoes(r.items)).catch(() => setPlantoes([]));
    api('/feed?kind=sala').then((r) => setSalas(r.items)).catch(() => setSalas([]));
    api('/matches').then((r) => setMatches(r.items)).catch(() => {});
  };
  useEffect(load, []);

  const confirmed = matches.filter((m) => ['confirmado', 'concluido'].includes(m.status));
  const upcoming = matches
    .filter((m) => m.status === 'confirmado' && m.listing.date >= new Date().toISOString().slice(0, 10))
    .sort((a, b) => a.listing.date.localeCompare(b.listing.date));
  const pending = matches.filter((m) => m.status === 'match').length;
  const earned = confirmed.filter((m) => m.listing.kind === 'plantao').reduce((s, m) => s + m.price.net, 0);
  const urgent = (plantoes || []).filter((l) => l.urgent);
  const next = upcoming[0];

  const acceptUrgent = async (l) => {
    try {
      const r = await api(`/listings/${l.id}/accept-urgent`, { method: 'POST' });
      toast('Plantão confirmado! Você foi o primeiro a aceitar.');
      navigate(`/matches/${r.match_id}`);
    } catch (e) {
      toast(e.message);
      load();
    }
  };

  return (
    <div>
      <Greeting sub={professionLabel(me.profile.profession)} />
      <h1 className="display">Seus plantões,<br /><b>perto de você</b></h1>

      <div className="stats">
        <div className="stat">
          <div className="l"><Icon name="money" size={15} /> A receber</div>
          <div className="v">{brl(earned)}</div>
          <div className="tiny muted">{confirmed.length} confirmado(s)</div>
        </div>
        <div className="stat">
          <div className="l"><Icon name="chat" size={15} /> Matches</div>
          <div className="v">{matches.length} <small>{pending ? `${pending} aguardando` : 'no total'}</small></div>
        </div>
        <Link to="/explorar" className="stat" style={{ textDecoration: 'none', color: 'inherit' }}>
          <div className="l"><Icon name="steth" size={15} /> Plantões no raio</div>
          <div className="v">{plantoes ? plantoes.length : '…'} <small>até {me.profile.radius_km} km</small></div>
        </Link>
        <Link to="/explorar?tipo=sala" className="stat" style={{ textDecoration: 'none', color: 'inherit' }}>
          <div className="l"><Icon name="door" size={15} /> Salas livres</div>
          <div className="v">{salas ? salas.length : '…'} <small>perto</small></div>
        </Link>
      </div>

      {next && (
        <>
          <div className="section-title"><h2>Próximo plantão</h2></div>
          <Link to={`/matches/${next.id}`} className="card" style={{ display: 'block', textDecoration: 'none', background: 'linear-gradient(150deg, rgba(95,167,123,.92), rgba(47,118,80,.95))', color: '#fff' }}>
            <div className="row between">
              <span className="chip glass"><Icon name="check" size={13} /> Confirmado</span>
              <span className="small" style={{ opacity: 0.9 }}>{brl(next.price.net)}</span>
            </div>
            <h2 style={{ color: '#fff', margin: '12px 0 4px' }}>{next.listing.title}</h2>
            <div className="small" style={{ opacity: 0.92 }}>{next.space.name}</div>
            <div className="row small" style={{ marginTop: 10, gap: 14, opacity: 0.95 }}>
              <span className="row" style={{ gap: 5 }}><Icon name="calendar" size={15} /> {dateBR(next.listing.date)}</span>
              <span className="row" style={{ gap: 5 }}><Icon name="clock" size={15} /> {next.listing.start_time}–{next.listing.end_time}</span>
            </div>
          </Link>
        </>
      )}

      {urgent.length > 0 && (
        <>
          <div className="section-title"><h2>Urgentes perto de você</h2><span className="small muted">o primeiro leva</span></div>
          <div className="rows">
            {urgent.map((l) => (
              <div key={l.id} className="rowcard" style={{ cursor: 'default' }}>
                <KindTile kind="plantao" urgent />
                <div className="grow">
                  <div className="title">{l.title}</div>
                  <div className="small muted">{l.space.name} · {dateBR(l.date)} · {km(l.distance_km)}</div>
                  <div className="small" style={{ color: 'var(--brand-deep)', fontWeight: 600 }}>Você recebe {brl(l.pro_receives)}</div>
                </div>
                <button className="btn-dark btn-sm" onClick={() => acceptUrgent(l)}>Aceitar</button>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="section-title"><h2>Clínicas procurando plantonista</h2><Link to="/explorar" className="small">Ver todas</Link></div>
      {plantoes && plantoes.filter((l) => !l.urgent).length === 0 && <Empty icon="steth" title="Nenhum plantão novo no seu raio"><p className="small">Aumente o raio ou ajuste o mínimo no perfil.</p></Empty>}
      <div className="rows">
        {(plantoes || []).filter((l) => !l.urgent).slice(0, 3).map((l) => <ListingRow key={l.id} l={l} to="/explorar" />)}
      </div>

      <div className="section-title"><h2>Salas disponíveis</h2><Link to="/explorar?tipo=sala" className="small">Ver todas</Link></div>
      {salas && salas.length === 0 && <Empty icon="door" title="Nenhuma sala livre no seu raio" />}
      <div className="rows">
        {(salas || []).slice(0, 3).map((l) => <ListingRow key={l.id} l={l} to="/explorar?tipo=sala" />)}
      </div>

      {plantoes && salas && (
        <>
          <div className="section-title"><h2>No mapa</h2><Link to="/mapa" className="small">Abrir mapa</Link></div>
          <div style={{ position: 'relative' }} onClick={() => navigate('/mapa')}>
            <MapView
              center={{ lat: me.profile.lat, lng: me.profile.lng }}
              radiusKm={me.profile.radius_km}
              points={[...plantoes, ...salas].map((l) => ({ id: `${l.kind}${l.id}`, lat: l.space.lat, lng: l.space.lng, kind: l.urgent ? 'urgent' : l.kind }))}
            />
            <div style={{ position: 'absolute', inset: 0, zIndex: 500, cursor: 'pointer' }} />
          </div>
        </>
      )}
    </div>
  );
}

function SpaceHome() {
  const { me } = useApp();
  const [items, setItems] = useState(null);
  const [matches, setMatches] = useState([]);
  const [nearby, setNearby] = useState(null);
  useEffect(() => {
    api('/my/listings').then((r) => setItems(r.items)).catch(() => setItems([]));
    api('/matches').then((r) => setMatches(r.items)).catch(() => {});
    api('/nearby-pros').then((r) => setNearby(r.items)).catch(() => setNearby([]));
  }, []);
  const open = (items || []).filter((l) => l.status === 'aberta');
  const interested = open.reduce((s, l) => s + l.interested, 0);
  const pending = matches.filter((m) => m.status === 'match').length;
  const isRooms = me.profile.space_type === 'sala_avulsa';

  return (
    <div>
      <Greeting sub={spaceTypeLabel(me.profile.space_type)} />
      <h1 className="display">{isRooms ? <>Suas salas,<br /><b>sempre ocupadas</b></> : <>Seu plantão,<br /><b>coberto rápido</b></>}</h1>

      <div className="stats">
        <div className="stat"><div className="l"><Icon name="file" size={15} /> Vagas abertas</div><div className="v">{items ? open.length : '…'}</div></div>
        <div className="stat"><div className="l"><Icon name="heart" size={15} /> Interessados</div><div className="v">{interested}</div></div>
        <Link to="/matches" className="stat" style={{ textDecoration: 'none', color: 'inherit' }}>
          <div className="l"><Icon name="chat" size={15} /> Matches</div>
          <div className="v">{matches.length} <small>{pending ? `${pending} p/ confirmar` : ''}</small></div>
        </Link>
        <Link to="/mapa" className="stat" style={{ textDecoration: 'none', color: 'inherit' }}>
          <div className="l"><Icon name="users" size={15} /> Profissionais perto</div>
          <div className="v">{nearby ? nearby.length : '…'} <small>até 25 km</small></div>
        </Link>
      </div>

      <Link to="/vagas/nova" className="btn btn-dark btn-block btn-lg" style={{ marginTop: 16 }}>
        <Icon name="plus" /> {isRooms ? 'Publicar sala' : 'Publicar plantão ou sala'}
      </Link>

      <div className="section-title"><h2>Suas vagas</h2><Link to="/vagas" className="small">Ver todas</Link></div>
      {items && items.length === 0 && <Empty icon="file" title="Você ainda não publicou nada" />}
      <div className="rows">
        {open.slice(0, 5).map((l) => (
          <ListingRow
            key={l.id}
            l={l}
            to={`/vagas/${l.id}`}
            right={
              <span className="row" style={{ gap: 6 }}>
                {l.interested > 0 && <span className="chip ok"><Icon name="heart" size={12} /> {l.interested}</span>}
                {l.matches > 0 && <span className="chip"><Icon name="chat" size={12} /> {l.matches}</span>}
              </span>
            }
          />
        ))}
      </div>

      {nearby && nearby.length > 0 && (
        <>
          <div className="section-title"><h2>Profissionais por perto</h2><Link to="/mapa" className="small">Ver no mapa</Link></div>
          <div className="pills" style={{ gap: 12 }}>
            {nearby.slice(0, 10).map((p) => (
              <Link key={p.id} to={`/profissional/${p.id}`} className="center" style={{ textDecoration: 'none', color: 'inherit', width: 72, flexShrink: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'center' }}><Avatar name={p.name} /></div>
                <div className="tiny" style={{ marginTop: 4, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{firstName(p.name)}</div>
                <div className="tiny muted">{km(p.distance_km)}</div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
