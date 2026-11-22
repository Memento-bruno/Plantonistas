import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, brl } from '../api.js';
import { useApp } from '../App.jsx';
import { SwipeCard, ListingCardContent, Modal, DateStrip, Empty } from '../components.jsx';
import { ListingRow } from './Home.jsx';
import Icon from '../icons.jsx';

export default function Feed() {
  const { me, toast } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const kind = params.get('tipo') === 'sala' ? 'sala' : 'plantao';
  const [data, setData] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [view, setView] = useState('cards');
  const [day, setDay] = useState(params.get('dia'));
  const [sort, setSort] = useState('perto');
  const [error, setError] = useState(null);
  const [counterFor, setCounterFor] = useState(null);
  const [counter, setCounter] = useState('');
  const [matchPop, setMatchPop] = useState(null);
  const [detail, setDetail] = useState(null);

  const load = () => {
    setError(null);
    setData(null);
    api(`/feed?kind=${kind}${showAll ? '&showAll=1' : ''}`).then(setData).catch((e) => setError(e.message));
  };
  useEffect(load, [kind, showAll]);

  const feePct = me.fee_pct;
  const counts = useMemo(() => (data?.items || []).reduce((m, l) => ({ ...m, [l.date]: (m[l.date] || 0) + 1 }), {}), [data]);
  const SORTS = {
    perto: null, // ordem do servidor: urgentes, interessadas em você, mais perto
    valor: (a, b) => b.price - a.price,
    cedo: (a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time),
  };
  const filtered = (data?.items || []).filter((l) => !day || l.date === day);
  const items = SORTS[sort] ? [...filtered].sort(SORTS[sort]) : filtered;
  const top = items[0];

  const removeItem = (id) => setData((d) => ({ ...d, items: d.items.filter((x) => x.id !== id) }));

  const swipe = async (l, value, counterOffer) => {
    removeItem(l.id);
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
      toast('Plantão confirmado! Você foi o primeiro a aceitar.');
      navigate(`/matches/${r.match_id}`);
    } catch (e) {
      toast(e.message);
      load();
    }
  };

  return (
    <div className="stack">
      <h1 style={{ margin: 0 }}>Explorar</h1>
      <div className="seg">
        <button className={kind === 'plantao' ? 'on' : ''} onClick={() => { setParams({}); setDay(null); }}><Icon name="steth" size={16} /> Plantões</button>
        <button className={kind === 'sala' ? 'on' : ''} onClick={() => { setParams({ tipo: 'sala' }); setDay(null); }}><Icon name="door" size={16} /> Salas</button>
      </div>
      <DateStrip value={day} onChange={setDay} counts={counts} allowAll days={14} />

      <div className="pills">
        {[['perto', 'Mais perto'], ['valor', 'Maior valor'], ['cedo', 'Mais cedo']].map(([id, label]) => (
          <button key={id} className={'pill' + (sort === id ? ' on' : '')} onClick={() => setSort(id)}>{label}</button>
        ))}
      </div>

      <div className="row between">
        <div className="small muted">
          {items.length} {kind === 'plantao' ? 'plantão(ões)' : 'sala(s)'} até {data?.radius_km ?? me.profile.radius_km} km
          {kind === 'plantao' && data ? ` · mín. ${brl(data.min_rate)}` : ''}
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button className={'icon-btn' + (view === 'cards' ? ' btn-dark' : '')} style={{ width: 38, height: 38 }} onClick={() => setView('cards')} aria-label="Cartões"><Icon name="cards" size={18} /></button>
          <button className={'icon-btn' + (view === 'list' ? ' btn-dark' : '')} style={{ width: 38, height: 38 }} onClick={() => setView('list')} aria-label="Lista"><Icon name="list" size={18} /></button>
        </div>
      </div>

      {kind === 'plantao' && data && (data.hidden_below_min > 0 || showAll) && (
        <label className="row small" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
          Mostrar também vagas abaixo do meu mínimo{!showAll ? ` (${data.hidden_below_min})` : ''} para mandar contraproposta
        </label>
      )}

      {error && <div className="error">{error}</div>}
      {!data && !error && <div className="empty">Carregando…</div>}

      {data && items.length === 0 && (
        <Empty icon={kind === 'plantao' ? 'steth' : 'door'} title={day ? 'Nada nesse dia' : `Nenhuma ${kind === 'plantao' ? 'vaga de plantão' : 'sala'} nova no seu raio`}>
          <p className="small">{day ? 'Escolha outra data.' : 'Aumente o raio ou ajuste o valor mínimo no seu perfil.'}</p>
        </Empty>
      )}

      {data && items.length > 0 && view === 'cards' && (
        <>
          <div className="deck">
            {items[1] && <div className="swipe-card behind"><ListingCardContent l={items[1]} feePct={feePct} /></div>}
            <SwipeCard key={top.id} onSwipe={(dir) => swipe(top, dir)}>
              <ListingCardContent l={top} feePct={feePct} />
            </SwipeCard>
          </div>
          <div className="actions">
            <button className="round nope" title="Passar" aria-label="Passar" onClick={() => swipe(top, 'pass')}><Icon name="x" size={26} stroke={2.2} /></button>
            {kind === 'plantao' && (
              <button className="round small" title="Contraproposta" aria-label="Contraproposta" onClick={() => { setCounter(String(Math.max(top.price, Math.ceil(data.min_rate / (1 - feePct / 100) / 10) * 10))); setCounterFor(top); }}>
                <Icon name="money" size={20} />
              </button>
            )}
            <button className="round like" title="Tenho interesse" aria-label="Tenho interesse" onClick={() => swipe(top, 'like')}><Icon name="heart" size={30} style={{ fill: '#fff' }} /></button>
          </div>
          {top.urgent && kind === 'plantao' && (
            <button className="btn-dark btn-block btn-lg" onClick={() => acceptUrgent(top)}><Icon name="bolt" /> Aceitar agora (o primeiro leva)</button>
          )}
          <p className="center small muted">Arraste para a direita se tiver interesse, para a esquerda para passar.</p>
        </>
      )}

      {data && items.length > 0 && view === 'list' && (
        <div className="rows">
          {items.map((l) => <ListingRow key={l.id} l={l} onClick={() => setDetail(l)} />)}
        </div>
      )}

      {detail && (
        <Modal onClose={() => setDetail(null)}>
          <div className="swipe-card" style={{ position: 'relative', maxHeight: '64vh', boxShadow: 'none' }}>
            <ListingCardContent l={detail} feePct={feePct} />
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="grow" onClick={() => { swipe(detail, 'pass'); setDetail(null); }}>Passar</button>
            <button className="grow btn-primary" onClick={() => { swipe(detail, 'like'); setDetail(null); }}><Icon name="heart" size={18} /> Tenho interesse</button>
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
              <button className="grow btn-dark" onClick={() => { swipe(counterFor, 'like', Number(counter)); setCounterFor(null); }}>Enviar interesse</button>
            </div>
          </div>
        </Modal>
      )}

      {matchPop && (
        <Modal onClose={() => setMatchPop(null)}>
          <div className="match-pop stack">
            <div className="big"><Icon name="heart" size={40} style={{ fill: 'currentColor' }} /></div>
            <h2>Deu match!</h2>
            <p className="muted">{matchPop.l.space.name} também tem interesse em você para "{matchPop.l.title}". O chat e os contatos estão liberados.</p>
            <button className="btn-dark btn-block btn-lg" onClick={() => navigate(`/matches/${matchPop.id}`)}>Abrir conversa</button>
            <button className="btn-block" onClick={() => setMatchPop(null)}>Continuar explorando</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
