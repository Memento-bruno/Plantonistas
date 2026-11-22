import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, brl, dateBR, km } from '../api.js';
import { useApp } from '../App.jsx';
import { professionLabel, spaceTypeLabel } from '../shared/catalog.js';
import { Avatar, KindTile, MapView, Empty, DateStrip, UrgentConfirm } from '../components.jsx';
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
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="title clamp2">{l.title}</div>
        <div className="small" style={{ fontWeight: 600 }}>{dateBR(l.date)} · {l.start_time}–{l.end_time}</div>
        {(l.space || l.distance_km != null) && (
          <div className="small muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {l.space ? l.space.name : ''}{l.space && l.distance_km != null ? ' · ' : ''}{l.distance_km != null ? km(l.distance_km) : ''}
          </div>
        )}
        {right !== undefined && right !== null && <div style={{ marginTop: 6 }}>{right}</div>}
      </div>
      {right === undefined && <strong className="small" style={{ color: 'var(--brand-deep)' }}>{brl(l.kind === 'plantao' ? l.pro_receives ?? l.price : l.price)}</strong>}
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
      load();
    } finally {
      setAccepting(false);
    }
  };

  const allItems = [...(plantoes || []), ...(salas || [])];
  const counts = allItems.reduce((m, l) => ({ ...m, [l.date]: (m[l.date] || 0) + 1 }), {});

  return (
    <div className="wide dash">
      <div className="dash-head">
        <Greeting sub={professionLabel(me.profile.profession)} />
        <h1 className="display">Seus plantões, <b>perto de você</b></h1>
      </div>

      <div className="stats">
        <Link to="/agenda" className="stat">
          <div className="l"><Icon name="money" size={15} /> A receber</div>
          <div className="v">{brl(earned)}</div>
          <div className="tiny muted">{confirmed.length} {confirmed.length === 1 ? 'confirmado' : 'confirmados'} · ver agenda e ganhos</div>
        </Link>
        <Link to="/matches" className="stat">
          <div className="l"><Icon name="chat" size={15} /> Matches</div>
          <div className="v">{matches.length}</div>
          <div className="tiny muted">{pending ? `${pending} aguardando confirmação` : 'no total'}</div>
        </Link>
        <Link to="/explorar?tipo=plantao" className="stat">
          <div className="l"><Icon name="steth" size={15} /> Plantões no raio</div>
          <div className="v">{plantoes ? plantoes.length : '…'}</div>
          <div className="tiny muted">até {me.profile.radius_km} km</div>
        </Link>
        <Link to="/explorar?tipo=sala" className="stat">
          <div className="l"><Icon name="door" size={15} /> Salas livres</div>
          <div className="v">{salas ? salas.length : '…'}</div>
          <div className="tiny muted">perto de você</div>
        </Link>
      </div>

      <div className="dash-main">
        {next && (
          <>
            <div className="section-title"><h2>Próximo plantão</h2></div>
            <Link to={`/matches/${next.id}`} className="card nextcard">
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
            <div className="section-title"><h2>Urgentes perto de você</h2><span className="small muted">o primeiro que aceitar leva</span></div>
            <div className="rows">
              {urgent.map((l) => (
                <div key={l.id} className="rowcard urgentcard" style={{ cursor: 'default' }}>
                  <KindTile kind="plantao" urgent />
                  <div className="grow">
                    <div className="title">{l.title}</div>
                    <div className="small muted">{l.space.name} · {dateBR(l.date)} · {km(l.distance_km)}</div>
                    <div className="small" style={{ color: 'var(--brand-deep)', fontWeight: 600 }}>Você recebe {brl(l.pro_receives)}</div>
                  </div>
                  <button className="btn-dark btn-sm" onClick={() => setUrgentFor(l)}>Aceitar</button>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="section-title"><h2>Sua semana</h2><span className="small muted">dias com vagas no seu raio</span></div>
        <DateStrip value={null} onChange={(d) => d && navigate(`/explorar?tipo=plantao&dia=${d}`)} counts={counts} days={10} />

        <div className="section-title"><h2>Clínicas procurando plantonista</h2><Link to="/explorar?tipo=plantao" className="small">Ver todas</Link></div>
        {plantoes && plantoes.filter((l) => !l.urgent).length === 0 && <Empty icon="steth" title="Nenhum plantão novo no seu raio"><p className="small">Aumente o raio ou ajuste o mínimo no perfil.</p></Empty>}
        <div className="rows">
          {(plantoes || []).filter((l) => !l.urgent).slice(0, 4).map((l) => <ListingRow key={l.id} l={l} to="/explorar?tipo=plantao" />)}
        </div>
      </div>

      <div className="dash-side">
        {plantoes && salas && (
          <>
            <div className="section-title"><h2>No mapa</h2><Link to="/mapa" className="small">Abrir mapa</Link></div>
            <div style={{ position: 'relative' }} onClick={() => navigate('/mapa')}>
              <MapView
                center={{ lat: me.profile.lat, lng: me.profile.lng }}
                radiusKm={me.profile.radius_km}
                points={allItems.map((l) => ({ id: `${l.kind}${l.id}`, lat: l.space.lat, lng: l.space.lng, kind: l.urgent ? 'urgent' : l.kind }))}
              />
              <div style={{ position: 'absolute', inset: 0, zIndex: 500, cursor: 'pointer' }} />
            </div>
          </>
        )}
        <div className="section-title"><h2>Salas disponíveis</h2><Link to="/explorar?tipo=sala" className="small">Ver todas</Link></div>
        {salas && salas.length === 0 && <Empty icon="door" title="Nenhuma sala livre no seu raio" />}
        <div className="rows">
          {(salas || []).slice(0, 3).map((l) => <ListingRow key={l.id} l={l} to="/explorar?tipo=sala" />)}
        </div>
      </div>
      {urgentFor && <UrgentConfirm l={urgentFor} busy={accepting} onClose={() => setUrgentFor(null)} onConfirm={() => acceptUrgent(urgentFor)} />}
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
  const [team, setTeam] = useState(null);
  useEffect(() => { api('/my/team').then((r) => setTeam(r.items.length)).catch(() => {}); }, []);
  const ym = new Date().toLocaleDateString('sv').slice(0, 7);
  const monthMatches = matches.filter((m) => ['confirmado', 'concluido'].includes(m.status) && m.listing.date.startsWith(ym));
  const monthTotal = monthMatches.reduce((s, m) => s + (isRooms ? m.price.net : m.price.agreed), 0);
  const monthListings = (items || []).filter((l) => l.date.startsWith(ym) && l.status !== 'cancelada');
  const occupancy = monthListings.length ? Math.round((monthListings.filter((l) => l.status === 'preenchida').length / monthListings.length) * 100) : 0;

  const points = (nearby || []).map((p) => ({ id: p.id, lat: p.region?.lat, lng: p.region?.lng, radiusKm: p.region?.radius_km, area: true, kind: p.reaches_you ? 'pro' : 'proFar' }));

  return (
    <div className="wide dash">
      <div className="dash-head">
        <Greeting sub={spaceTypeLabel(me.profile.space_type)} />
        <div className="row between wrap" style={{ gap: 12, marginBottom: 14 }}>
          <h1 className="display" style={{ marginBottom: 6 }}>{isRooms ? <>Suas salas, <b>sempre ocupadas</b></> : <>Seu plantão, <b>coberto rápido</b></>}</h1>
          <div className="row wrap" style={{ gap: 8 }}>
            {!isRooms && <Link to="/vagas/nova?urgente=1" className="btn btn-lg btn-urgent"><Icon name="bolt" /> Cobrir falta agora</Link>}
            <Link to="/vagas/nova" className="btn btn-dark btn-lg publish-btn"><Icon name="plus" /> {isRooms ? 'Publicar horário de sala' : 'Publicar plantão ou sala'}</Link>
          </div>
        </div>
      </div>

      <div className="stats">
        <Link to="/vagas" className="stat"><div className="l"><Icon name="file" size={15} /> {isRooms ? 'Horários abertos' : 'Vagas abertas'}</div><div className="v">{items ? open.length : '…'}</div><div className="tiny muted">{isRooms ? 'publicados por você' : 'publicadas por você'}</div></Link>
        <Link to="/relatorio" className="stat"><div className="l"><Icon name="money" size={15} /> {isRooms ? 'Receita do mês' : 'Custo do mês'}</div><div className="v">{brl(monthTotal)}</div><div className="tiny muted">{isRooms ? `ocupação ${occupancy}% · ver relatório` : 'ver relatório'}</div></Link>
        <Link to="/equipe" className="stat"><div className="l"><Icon name="star" size={15} /> Equipe fixa</div><div className="v">{team ?? '…'}</div><div className="tiny muted">favoritos e gestores</div></Link>
        <div className="stat"><div className="l"><Icon name="heart" size={15} /> Interessados</div><div className="v">{interested}</div><div className="tiny muted">{isRooms ? 'querem suas salas' : 'curtiram suas vagas'}</div></div>
        <Link to="/matches" className="stat"><div className="l"><Icon name="chat" size={15} /> {isRooms ? 'Reservas' : 'Matches'}</div><div className="v">{matches.length}</div><div className="tiny muted">{pending ? `${pending} para confirmar` : 'no total'}</div></Link>
        <Link to="/mapa" className="stat"><div className="l"><Icon name="users" size={15} /> Profissionais perto</div><div className="v">{nearby ? nearby.length : '…'}</div><div className="tiny muted">até 60 km</div></Link>
      </div>

      <div className="dash-main">
        <div className="section-title"><h2>{isRooms ? 'Seus horários abertos' : 'Suas vagas abertas'}</h2><Link to="/vagas" className="small">{isRooms ? 'Ver todos' : 'Ver todas'}</Link></div>
        {items && open.length === 0 && <Empty icon="file" title={isRooms ? 'Nenhum horário aberto' : 'Nenhuma vaga aberta'}><p className="small">Publique um plantão ou uma sala para começar a receber interessados.</p></Empty>}
        <div className="rows">
          {open.slice(0, 6).map((l) => (
            <ListingRow
              key={l.id}
              l={l}
              to={`/vagas/${l.id}`}
              right={
                <span className="row" style={{ gap: 6 }}>
                  {l.interested > 0 && <span className="chip ok">{l.interested} {l.interested === 1 ? 'interessado' : 'interessados'}</span>}
                  {l.matches > 0 && <span className="chip">{l.matches} {l.matches === 1 ? 'conversa' : 'conversas'}</span>}
                </span>
              }
            />
          ))}
        </div>
      </div>

      <div className="dash-side">
        {nearby && nearby.length > 0 && (
          <>
            <div className="section-title"><h2>Profissionais por perto</h2><Link to="/mapa" className="small">Abrir mapa</Link></div>
            <div style={{ position: 'relative' }}>
              <MapView center={{ lat: me.profile.lat, lng: me.profile.lng }} radiusKm={12} points={points} />
              <Link to="/mapa" style={{ position: 'absolute', inset: 0, zIndex: 500 }} aria-label="Abrir mapa" />
            </div>
            <div className="pills" style={{ gap: 12, marginTop: 12 }}>
              {nearby.slice(0, 10).map((p) => (
                <Link key={p.id} to={`/profissional/${p.id}`} className="center" style={{ textDecoration: 'none', color: 'inherit', width: 72, flexShrink: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'center' }}><Avatar name={p.name} /></div>
                  <div className="tiny" style={{ marginTop: 4, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{firstName(p.name)}</div>
                  <div className="tiny muted">≈ {km(p.distance_km)}</div>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
