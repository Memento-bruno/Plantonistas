import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, brl, dateBR } from '../api.js';
import { useApp } from '../App.jsx';
import { SwipeCard, ListingCardContent, Modal, DateStrip, Empty, UrgentConfirm, TermsModal } from '../components.jsx';
import { ListingRow } from './Home.jsx';
import Icon from '../icons.jsx';

const KINDS = [
  ['plantao', 'steth', 'Plantão', 'Clínicas procurando quem cubra um turno.'],
  ['sala', 'door', 'Sala', 'Consultórios equipados para alugar por turno.'],
];
const SORT_LABELS = [['perto', 'Mais perto'], ['valor', 'Maior valor'], ['cedo', 'Mais cedo']];

export default function Feed() {
  const { me, toast } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [kind, setKind] = useState(['plantao', 'sala'].includes(params.get('tipo')) ? params.get('tipo') : null);
  const [feeds, setFeeds] = useState(null); // { plantao, sala }
  const [showAll, setShowAll] = useState(false);
  const [started, setStarted] = useState(false);
  const [view, setView] = useState('cards');
  const [day, setDay] = useState(params.get('dia'));
  const [sort, setSort] = useState('perto');
  const [error, setError] = useState(null);
  const [counterFor, setCounterFor] = useState(null);
  const [counter, setCounter] = useState('');
  const [matchPop, setMatchPop] = useState(null);
  const [detail, setDetail] = useState(null);
  const [history, setHistory] = useState([]); // cartões já vistos nesta sessão, para voltar
  const [urgentFor, setUrgentFor] = useState(null);
  const [accepting, setAccepting] = useState(false);
  const [termsFor, setTermsFor] = useState(null);

  const load = () => {
    setError(null);
    Promise.all([api(`/feed?kind=plantao${showAll ? '&showAll=1' : ''}`), api('/feed?kind=sala')])
      .then(([plantao, sala]) => setFeeds({ plantao, sala }))
      .catch((e) => setError(e.message));
  };
  useEffect(load, [showAll]);

  // No modo tela cheia a página de trás não rola.
  useEffect(() => {
    if (!started) return undefined;
    document.body.classList.add('noscroll');
    return () => document.body.classList.remove('noscroll');
  }, [started]);

  const data = kind && feeds ? feeds[kind] : null;
  const setData = (fn) => setFeeds((fs) => ({ ...fs, [kind]: fn(fs[kind]) }));
  const feePct = me.fee_pct;
  const counts = useMemo(() => (data?.items || []).reduce((m, l) => ({ ...m, [l.date]: (m[l.date] || 0) + 1 }), {}), [data]);
  const noun = (n) => (kind === 'sala' ? (n === 1 ? 'sala' : 'salas') : n === 1 ? 'plantão' : 'plantões');
  const SORTS = {
    perto: null, // ordem do servidor: urgentes, interessadas em você, mais perto
    valor: (a, b) => b.price - a.price,
    cedo: (a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time),
  };
  const filtered = (data?.items || []).filter((l) => !day || l.date === day);
  const items = SORTS[sort] ? [...filtered].sort(SORTS[sort]) : filtered;
  const top = items[0];

  const removeItem = (id) => setData((d) => ({ ...d, items: d.items.filter((x) => x.id !== id) }));

  const swipe = async (l, value, counterOffer, accepted) => {
    // Sala: antes do pedido, o profissional lê e aceita o termo e as regras.
    if (value === 'like' && l.kind === 'sala' && !accepted) return setTermsFor(l);
    removeItem(l.id);
    setHistory((h) => [...h.slice(-19), { l, kind, value }]);
    try {
      const r = await api(`/listings/${l.id}/swipe`, { method: 'POST', body: { value, counter_offer: counterOffer, accept_terms: accepted || undefined } });
      if (r.request) toast(r.instant ? 'Reserva confirmada na hora! Veja em Matches.' : 'Pedido de reserva enviado. O locador vai aprovar.');
      else if (r.match_id) setMatchPop({ id: r.match_id, l });
      else if (value === 'like') toast(counterOffer ? `Contraproposta de ${brl(counterOffer)} enviada.` : 'Interesse enviado! Se o espaço também curtir, vira match.');
    } catch (e) {
      toast(e.message);
    }
  };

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

  // Voltar: traz o último cartão de volta para o topo e desfaz a escolha feita nele.
  const lastSeen = [...history].reverse().find((h) => h.kind === kind);
  const undo = async () => {
    if (!lastSeen) return;
    const { l, value } = lastSeen;
    try {
      await api(`/listings/${l.id}/swipe`, { method: 'DELETE' });
      setHistory((h) => h.filter((x) => x !== lastSeen));
      setFeeds((fs) => ({ ...fs, [kind]: { ...fs[kind], items: [l, ...fs[kind].items.filter((x) => x.id !== l.id)] } }));
      setSort('perto');
      setDay((d) => (d && d !== l.date ? null : d));
      toast(value === 'like' ? 'Interesse desfeito. O cartão voltou.' : 'Cartão anterior de volta.');
    } catch (e) {
      toast(e.message);
      setHistory((h) => h.filter((x) => x !== lastSeen));
    }
  };

  const deck = data && (
    <>
      {items.length === 0 && (
        <Empty icon={kind === 'plantao' ? 'steth' : 'door'} title="Você viu tudo por aqui">
          <p className="small">Não há mais {noun(2)} {day ? `em ${dateBR(day)}` : 'no seu raio'}. Mude a data ou o tipo para continuar.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            {lastSeen && <button onClick={undo}><Icon name="undo" size={16} /> Voltar ao anterior</button>}
            <button className="btn-dark" onClick={() => setStarted(false)}>Mudar filtros</button>
          </div>
        </Empty>
      )}
      {items.length > 0 && view === 'cards' && (
        <>
          <div className="deck">
            {items[1] && <div className="swipe-card behind"><ListingCardContent l={items[1]} feePct={feePct} /></div>}
            <SwipeCard key={top.id} onSwipe={(dir) => swipe(top, dir)}>
              <ListingCardContent l={top} feePct={feePct} />
            </SwipeCard>
          </div>
          {top.urgent && kind === 'plantao' && (
            <button className="btn-dark btn-block" onClick={() => setUrgentFor(top)}><Icon name="bolt" /> Aceitar agora (o primeiro leva)</button>
          )}
          <div className="actions">
            <button className="round small" title="Voltar ao cartão anterior" aria-label="Voltar ao cartão anterior" disabled={!lastSeen} onClick={undo}><Icon name="undo" size={20} /></button>
            <button className="round nope" title="Passar" aria-label="Passar" onClick={() => swipe(top, 'pass')}><Icon name="x" size={26} stroke={2.2} /></button>
            {kind === 'plantao' && (
              <button className="round small" title="Contraproposta" aria-label="Contraproposta" onClick={() => { setCounter(String(Math.max(top.price, Math.ceil(data.min_rate / (1 - feePct / 100) / 10) * 10))); setCounterFor(top); }}>
                <Icon name="money" size={20} />
              </button>
            )}
            <button className="round like" title={kind === 'sala' ? 'Pedir reserva' : 'Tenho interesse'} aria-label={kind === 'sala' ? 'Pedir reserva' : 'Tenho interesse'} onClick={() => swipe(top, 'like')}><Icon name="heart" size={30} style={{ fill: '#fff' }} /></button>
          </div>
        </>
      )}
      {items.length > 0 && view === 'list' && (
        <div className="rows swipe-list">
          {items.map((l) => <ListingRow key={l.id} l={l} onClick={() => setDetail(l)} />)}
        </div>
      )}
    </>
  );

  return (
    <div className="stack">
      <div>
        <h1 style={{ margin: 0 }}>O que você procura?</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>Escolha o tipo e a data. Depois é só passar os cartões.</p>
      </div>

      <div className="choices">
        {KINDS.map(([id, icon, label, text]) => (
          <button key={id} type="button" className={'choice' + (kind === id ? ' on' : '')} aria-pressed={kind === id} onClick={() => { setKind(id); setDay(null); }}>
            <span className={'tile' + (id === 'sala' ? ' sala' : '')}><Icon name={icon} size={22} /></span>
            <span className="grow">
              <span className="title">{label}</span>
              <span className="small muted">{text}</span>
            </span>
            <span className="chip gray">{feeds ? feeds[id].items.length : '…'}</span>
          </button>
        ))}
      </div>

      {error && <div className="error">{error}</div>}

      {kind && (
        <>
          <div className="section-title"><h2>Para quando?</h2></div>
          <DateStrip value={day} onChange={setDay} counts={counts} allowAll days={14} />

          <div className="section-title"><h2>Ordenar por</h2></div>
          <div className="pills">
            {SORT_LABELS.map(([id, label]) => (
              <button key={id} type="button" className={'pill' + (sort === id ? ' on' : '')} onClick={() => setSort(id)}>{label}</button>
            ))}
          </div>

          {kind === 'plantao' && data && (data.hidden_below_min > 0 || showAll) && (
            <label className="row small" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
              Incluir vagas abaixo do meu mínimo{!showAll ? ` (${data.hidden_below_min})` : ''} para mandar contraproposta
            </label>
          )}
        </>
      )}

      <div className="start-bar">
        <button className="btn-primary btn-block btn-lg" disabled={!kind || !data || items.length === 0} onClick={() => { setView('cards'); setStarted(true); }}>
          {!kind ? 'Escolha plantão ou sala' : !data ? 'Carregando…' : items.length === 0 ? `Nenhum resultado ${day ? 'nesse dia' : 'no seu raio'}` : <>Ver {items.length} {noun(items.length)} <Icon name="chevron" size={18} /></>}
        </button>
        {kind && data && (
          <p className="center tiny muted" style={{ margin: '8px 0 0' }}>
            Até {data.radius_km ?? me.profile.radius_km} km de você{kind === 'plantao' ? ` · a partir de ${brl(data.min_rate)}` : ''}
          </p>
        )}
        {kind === 'plantao' && data?.hidden_by_profile > 0 && (
          <p className="center tiny muted" style={{ margin: '4px 0 0' }}>
            {data.hidden_by_profile} {data.hidden_by_profile === 1 ? 'plantão fora' : 'plantões fora'} da sua especialidade, dos seus dias ou turnos {data.hidden_by_profile === 1 ? 'ficou oculto' : 'ficaram ocultos'}. <Link to="/perfil">Ajustar no perfil</Link>
          </p>
        )}
      </div>

      {started && data && (
        <div className="swipe-full">
          <div className="swipe-full-in">
            <div className="swipe-head">
              <button className="btn-sm" onClick={() => setStarted(false)}><Icon name="back" size={16} /> Filtros</button>
              <div className="center grow">
                <div className="title">{kind === 'plantao' ? 'Plantões' : 'Salas'} · {day ? dateBR(day) : 'qualquer data'}</div>
                <div className="tiny muted">{items.length} {items.length === 1 ? 'restante' : 'restantes'}</div>
              </div>
              <button className="icon-btn" onClick={() => setView(view === 'cards' ? 'list' : 'cards')} aria-label={view === 'cards' ? 'Ver em lista' : 'Ver em cartões'}>
                <Icon name={view === 'cards' ? 'list' : 'cards'} size={18} />
              </button>
            </div>
            {deck}
          </div>
        </div>
      )}

      {termsFor && <TermsModal l={termsFor} onClose={() => setTermsFor(null)} onConfirm={async () => { const l = termsFor; setTermsFor(null); await swipe(l, 'like', undefined, true); }} />}
      {urgentFor && <UrgentConfirm l={urgentFor} busy={accepting} onClose={() => setUrgentFor(null)} onConfirm={() => acceptUrgent(urgentFor)} />}

      {detail && (
        <Modal onClose={() => setDetail(null)}>
          <div className="swipe-card" style={{ position: 'relative', maxHeight: '64vh', boxShadow: 'none' }}>
            <ListingCardContent l={detail} feePct={feePct} />
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="grow" onClick={() => { swipe(detail, 'pass'); setDetail(null); }}>Passar</button>
            <button className="grow btn-primary" onClick={() => { swipe(detail, 'like'); setDetail(null); }}><Icon name="heart" size={18} /> {detail.kind === 'sala' ? 'Pedir reserva' : 'Tenho interesse'}</button>
          </div>
        </Modal>
      )}

      {counterFor && (
        <Modal onClose={() => setCounterFor(null)}>
          <div className="stack">
            <h2>Contraproposta</h2>
            <p className="small muted">A clínica oferece {brl(counterFor.price)} (você receberia {brl(counterFor.pro_receives)}). Quanto a clínica precisaria pagar para você topar?</p>
            <label className="field">Valor pago pela clínica (R$)
              <input type="number" value={counter} onChange={(e) => setCounter(e.target.value)} min="0" step="any" inputMode="decimal" />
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
