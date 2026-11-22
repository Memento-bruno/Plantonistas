import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, brl, dateBR, km } from '../api.js';
import { useApp } from '../App.jsx';
import { professionLabel } from '../shared/catalog.js';
import { SwipeCard, ProCardContent, MapView, Modal, PriceBox } from '../components.jsx';

export default function Candidates() {
  const { id } = useParams();
  const { me, toast } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [view, setView] = useState('cards');
  const [matchPop, setMatchPop] = useState(null);

  const load = () => api(`/listings/${id}/candidates`).then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [id]);

  const swipe = async (p, value) => {
    setData((d) => ({ ...d, items: d.items.filter((x) => x.id !== p.id) }));
    try {
      const r = await api(`/listings/${id}/candidates/${p.id}/swipe`, { method: 'POST', body: { value } });
      if (r.match_id) setMatchPop({ id: r.match_id, p });
      else if (value === 'like') toast('Interesse registrado. Se o profissional também curtir, vira match.');
    } catch (e) {
      toast(e.message);
    }
  };

  const cancel = async () => {
    if (!confirmCancel) return setConfirmCancel(true);
    await api(`/listings/${id}/cancel`, { method: 'POST' });
    toast('Vaga cancelada.');
    navigate('/vagas');
  };
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (error) return <div className="error">{error}</div>;
  if (!data) return <div className="empty">Carregando…</div>;
  const l = data.listing;
  const items = data.items;
  const top = items[0];

  return (
    <div className="stack">
      <Link to="/vagas" className="small">← Minhas vagas</Link>
      <div className="card stack">
        <div className="row wrap" style={{ gap: 6 }}>
          <span className="chip">{l.kind === 'plantao' ? '🩺 Plantão' : '🚪 Sala'}</span>
          {l.urgent && <span className="chip urgent">⚡ Urgente</span>}
          <span className="chip gray">{l.status}</span>
        </div>
        <h2>{l.title}</h2>
        <div className="small muted">{dateBR(l.date)} · {l.start_time}–{l.end_time} · {professionLabel(l.profession)}{l.specialty ? ` · ${l.specialty}` : ''}</div>
        <details>
          <summary className="small" style={{ cursor: 'pointer' }}>{l.kind === 'plantao' ? `Você paga ${brl(l.price)} · profissional recebe ${brl(l.net)}` : `Turno ${brl(l.price)} · você recebe ${brl(l.net)}`}</summary>
          <div style={{ marginTop: 8 }}><PriceBox kind={l.kind} price={l.price} feePct={l.fee_pct} perspective="space" /></div>
        </details>
        {l.status === 'aberta' && (
          <div className="row">
            <Link to={`/vagas/${id}/editar`} className="btn btn-sm grow">Editar</Link>
            <button className="btn-sm btn-danger grow" onClick={cancel}>{confirmCancel ? 'Toque de novo para cancelar' : 'Cancelar vaga'}</button>
          </div>
        )}
      </div>

      {l.status !== 'aberta' ? (
        <div className="notice">Esta vaga está {l.status}. Veja os detalhes em <Link to="/matches">Matches</Link>.</div>
      ) : (
        <>
          <div className="row between">
            <h2 style={{ margin: 0 }}>{l.kind === 'plantao' ? 'Profissionais compatíveis' : 'Profissionais interessados e próximos'}</h2>
            <span className="small muted">{items.length}</span>
          </div>
          <div className="tabs">
            <button className={view === 'cards' ? 'on' : ''} onClick={() => setView('cards')}>Cartões</button>
            <button className={view === 'map' ? 'on' : ''} onClick={() => setView('map')}>Mapa</button>
          </div>
          {items.length === 0 ? (
            <div className="empty card">
              <div className="big">🕐</div>
              <p>Nenhum profissional novo compatível por enquanto.</p>
              <p className="small">Quem curtir sua vaga aparece aqui primeiro. Aumentar o valor ou marcar como urgente atrai mais gente.</p>
            </div>
          ) : view === 'cards' ? (
            <>
              <div className="deck">
                {items[1] && <div className="swipe-card behind"><ProCardContent p={items[1]} listing={l} feePct={l.fee_pct} /></div>}
                <SwipeCard key={top.id} onSwipe={(dir) => swipe(top, dir)}>
                  <ProCardContent p={top} listing={l} feePct={l.fee_pct} />
                </SwipeCard>
              </div>
              <div className="actions">
                <button className="round nope" onClick={() => swipe(top, 'pass')} title="Passar">✕</button>
                <Link className="btn round small" to={`/profissional/${top.id}`} title="Ver currículo">📄</Link>
                <button className="round like" onClick={() => swipe(top, 'like')} title="Tenho interesse">♥</button>
              </div>
              <p className="center small muted">Ordenados por: quem curtiu sua vaga, depois do mais próximo para o mais distante.</p>
            </>
          ) : (
            <MapView
              tall
              center={{ lat: me.profile.lat, lng: me.profile.lng }}
              points={items.map((p) => ({ id: p.id, lat: p.approx_lat, lng: p.approx_lng, label: `${p.name} · ${km(p.distance_km)}`, color: p.pro_interested ? '#16a34a' : '#0f766e' }))}
              onSelect={(p) => navigate(`/profissional/${p.id}`)}
            />
          )}
          {view === 'map' && (
            <div className="card" style={{ padding: 0 }}>
              {items.map((p) => (
                <Link key={p.id} to={`/profissional/${p.id}`} className="list-item">
                  <div className="grow">
                    <strong>{p.name}</strong> {p.pro_interested && <span className="chip ok">💚</span>}
                    <div className="small muted">{p.specialties.join(', ')} · {km(p.distance_km)}</div>
                  </div>
                  <span className="small">mín. {brl(p.min_rate)}</span>
                </Link>
              ))}
            </div>
          )}
        </>
      )}

      {matchPop && (
        <Modal onClose={() => setMatchPop(null)}>
          <div className="match-pop stack">
            <div className="big">🎉</div>
            <h2>Deu match!</h2>
            <p>{matchPop.p.name} também tem interesse nesta vaga. Converse e confirme {l.kind === 'plantao' ? 'o plantão' : 'a reserva'}.</p>
            <button className="btn-primary btn-block" onClick={() => navigate(`/matches/${matchPop.id}`)}>Abrir conversa</button>
            <button className="btn-block" onClick={() => setMatchPop(null)}>Continuar</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
