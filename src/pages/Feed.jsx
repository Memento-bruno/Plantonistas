import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, brl, km, dateBR } from '../api.js';
import { useApp } from '../App.jsx';
import { SwipeCard, ListingCardContent, MapView, Modal } from '../components.jsx';

export default function Feed({ kind }) {
  const { me, toast } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [view, setView] = useState('cards');
  const [error, setError] = useState(null);
  const [counterFor, setCounterFor] = useState(null);
  const [counter, setCounter] = useState('');
  const [matchPop, setMatchPop] = useState(null);
  const [detail, setDetail] = useState(null);

  const load = () => {
    setError(null);
    api(`/feed?kind=${kind}${showAll ? '&showAll=1' : ''}`).then(setData).catch((e) => setError(e.message));
  };
  useEffect(load, [kind, showAll]);

  const feePct = me.fee_pct;
  const items = data?.items || [];
  const top = items[0];

  const removeTop = (id) => setData((d) => ({ ...d, items: d.items.filter((x) => x.id !== id) }));

  const swipe = async (l, value, counterOffer) => {
    removeTop(l.id);
    try {
      const r = await api(`/listings/${l.id}/swipe`, { method: 'POST', body: { value, counter_offer: counterOffer } });
      if (r.match_id) setMatchPop({ id: r.match_id, l });
      else if (value === 'like') toast(counterOffer ? `Contraproposta de ${brl(counterOffer)} enviada.` : 'Interesse enviado! Se o espaço também curtir, vira match.');
    } catch (e) {
      toast(e.message);
    }
  };

  const acceptUrgent = async (l) => {
    try {
      const r = await api(`/listings/${l.id}/accept-urgent`, { method: 'POST' });
      removeTop(l.id);
      toast('Plantão confirmado! Você foi o primeiro a aceitar.');
      navigate(`/matches/${r.match_id}`);
    } catch (e) {
      toast(e.message);
      load();
    }
  };

  const center = { lat: me.profile.lat, lng: me.profile.lng };

  return (
    <div className="stack">
      <div className="row between">
        <div>
          <h1 style={{ margin: 0 }}>{kind === 'plantao' ? 'Plantões perto de você' : 'Salas para alugar'}</h1>
          <div className="small muted">Até {data?.radius_km ?? me.profile.radius_km} km{kind === 'plantao' && data ? ` · você recebe a partir de ${brl(data.min_rate)}` : ''}</div>
        </div>
      </div>
      <div className="tabs">
        <button className={view === 'cards' ? 'on' : ''} onClick={() => setView('cards')}>Cartões</button>
        <button className={view === 'map' ? 'on' : ''} onClick={() => setView('map')}>Mapa</button>
        <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>Lista</button>
      </div>

      {kind === 'plantao' && data && (data.hidden_below_min > 0 || showAll) && (
        <label className="row small" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} style={{ width: 'auto' }} />
          Mostrar também vagas abaixo do meu mínimo{!showAll ? ` (${data.hidden_below_min})` : ''} para mandar contraproposta
        </label>
      )}

      {error && <div className="error">{error}</div>}
      {!data && !error && <div className="empty">Carregando vagas…</div>}

      {data && view === 'cards' && (
        items.length === 0 ? (
          <div className="empty card">
            <div className="big">🔎</div>
            <p>Nenhuma {kind === 'plantao' ? 'vaga de plantão' : 'sala'} nova no seu raio agora.</p>
            <p className="small">Aumente o raio ou ajuste o valor mínimo no seu perfil.</p>
          </div>
        ) : (
          <>
            <div className="deck">
              {items[1] && <div className="swipe-card behind"><ListingCardContent l={items[1]} feePct={feePct} /></div>}
              <SwipeCard key={top.id} onSwipe={(dir) => swipe(top, dir)}>
                <ListingCardContent l={top} feePct={feePct} />
              </SwipeCard>
            </div>
            <div className="actions">
              <button className="round nope" title="Passar" onClick={() => swipe(top, 'pass')}>✕</button>
              {kind === 'plantao' && (
                <button className="round small" title="Contraproposta" onClick={() => { setCounter(String(Math.max(top.price, Math.ceil(data.min_rate / (1 - feePct / 100) / 10) * 10))); setCounterFor(top); }}>💲</button>
              )}
              <button className="round like" title="Tenho interesse" onClick={() => swipe(top, 'like')}>♥</button>
            </div>
            {top.urgent && kind === 'plantao' && (
              <button className="btn-accent btn-block" onClick={() => acceptUrgent(top)}>⚡ Aceitar agora (o primeiro leva)</button>
            )}
            <p className="center small muted">Arraste para a direita se tiver interesse, para a esquerda para passar. {items.length} na fila.</p>
          </>
        )
      )}

      {data && view === 'map' && (
        <>
          <MapView
            tall
            center={center}
            radiusKm={data.radius_km}
            points={items.map((l) => ({ id: l.id, lat: l.space.lat, lng: l.space.lng, label: `${l.title} · ${kind === 'plantao' ? brl(l.pro_receives) : brl(l.price)}`, color: l.urgent ? '#dc2626' : kind === 'sala' ? '#4f46e5' : '#0f766e', l }))}
            onSelect={(p) => setDetail(p.l)}
          />
          <p className="small muted center">Toque num ponto para ver a vaga. Azul é você.</p>
        </>
      )}

      {data && view === 'list' && (
        <div className="card" style={{ padding: 0 }}>
          {items.length === 0 && <div className="empty">Nada por aqui.</div>}
          {items.map((l) => (
            <div key={l.id} className="list-item" onClick={() => setDetail(l)} style={{ cursor: 'pointer' }}>
              <div className="grow">
                <div className="row wrap" style={{ gap: 4 }}>
                  <strong>{l.title}</strong>
                  {l.urgent && <span className="chip urgent">⚡</span>}
                  {l.space_interested && <span className="chip ok">💚</span>}
                </div>
                <div className="small muted">{l.space.name} · {dateBR(l.date)} {l.start_time}–{l.end_time} · {km(l.distance_km)}</div>
              </div>
              <strong style={{ color: 'var(--brand)' }}>{brl(kind === 'plantao' ? l.pro_receives : l.price)}</strong>
            </div>
          ))}
        </div>
      )}

      {detail && (
        <Modal onClose={() => setDetail(null)}>
          <div className="swipe-card" style={{ position: 'relative', maxHeight: '70vh' }}>
            <ListingCardContent l={detail} feePct={feePct} />
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="grow" onClick={() => { swipe(detail, 'pass'); setDetail(null); }}>Passar</button>
            <button className="grow btn-primary" onClick={() => { swipe(detail, 'like'); setDetail(null); }}>♥ Tenho interesse</button>
          </div>
        </Modal>
      )}

      {counterFor && (
        <Modal onClose={() => setCounterFor(null)}>
          <div className="stack">
            <h2>Contraproposta</h2>
            <p className="small muted">A clínica oferece {brl(counterFor.price)} (você receberia {brl(counterFor.pro_receives)}). Quanto a clínica precisaria pagar para você topar?</p>
            <label className="field">Valor pago pela clínica (R$)
              <input type="number" value={counter} onChange={(e) => setCounter(e.target.value)} min={counterFor.price} step="10" />
            </label>
            <div className="price">
              <div className="line"><span>Taxa ({feePct}%)</span><span>− {brl((Number(counter) * feePct) / 100)}</span></div>
              <div className="line total"><span>Você receberia</span><span>{brl(Number(counter) * (1 - feePct / 100))}</span></div>
            </div>
            <div className="row">
              <button className="grow" onClick={() => setCounterFor(null)}>Cancelar</button>
              <button className="grow btn-primary" onClick={() => { swipe(counterFor, 'like', Number(counter)); setCounterFor(null); }}>Enviar interesse</button>
            </div>
          </div>
        </Modal>
      )}

      {matchPop && (
        <Modal onClose={() => setMatchPop(null)}>
          <div className="match-pop stack">
            <div className="big">🎉</div>
            <h2>Deu match!</h2>
            <p>{matchPop.l.space.name} também tem interesse em você para "{matchPop.l.title}". O chat e os contatos estão liberados.</p>
            <button className="btn-primary btn-block" onClick={() => navigate(`/matches/${matchPop.id}`)}>Abrir conversa</button>
            <button className="btn-block" onClick={() => setMatchPop(null)}>Continuar vendo vagas</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
