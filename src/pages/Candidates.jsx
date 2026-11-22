import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, brl, dateBR, km } from '../api.js';
import { useApp } from '../App.jsx';
import { professionLabel } from '../shared/catalog.js';
import { SwipeCard, ProCardContent, MapView, Modal, PriceBox, KindTile, Empty, Avatar } from '../components.jsx';
import Icon from '../icons.jsx';

const STATUS = { aberta: 'Aberta', preenchida: 'Preenchida', cancelada: 'Cancelada' };

export default function Candidates() {
  const { id } = useParams();
  const { me, toast } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [view, setView] = useState('cards');
  const [matchPop, setMatchPop] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [selId, setSelId] = useState(null);

  useEffect(() => { api(`/listings/${id}/candidates`).then(setData).catch((e) => setError(e.message)); }, [id]);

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
  const items = data?.items || [];
  const points = useMemo(() => items.map((p) => ({ id: p.id, lat: p.region?.lat, lng: p.region?.lng, radiusKm: p.region?.radius_km, area: true, kind: 'pro', label: p.name })), [items]);
  const onSelect = useCallback((p) => setSelId(p.id), []);

  if (error) return <div className="error">{error}</div>;
  if (!data) return <div className="empty">Carregando…</div>;
  const l = data.listing;
  const top = items[0];
  const sel = items.find((p) => p.id === selId) || items[0];

  return (
    <div className="stack">
      <Link to="/inicio" className="btn btn-sm" style={{ alignSelf: 'flex-start' }}><Icon name="back" size={16} /> Voltar</Link>
      <div className="card stack">
        <div className="row" style={{ gap: 12 }}>
          <KindTile kind={l.kind} urgent={l.urgent} />
          <div className="grow">
            <h2 style={{ margin: 0 }}>{l.title}</h2>
            <div className="small muted">{dateBR(l.date)} · {l.start_time}–{l.end_time} · {professionLabel(l.profession)}{l.specialty ? ` · ${l.specialty}` : ''}</div>
          </div>
          <span className={'chip ' + (l.status === 'aberta' ? 'ok' : 'gray')}>{STATUS[l.status]}</span>
        </div>
        <details>
          <summary className="small row" style={{ cursor: 'pointer', gap: 6 }}>
            <Icon name="money" size={16} />
            {l.kind === 'plantao' ? `Você paga ${brl(l.price)} · profissional recebe ${brl(l.net)}` : `Turno ${brl(l.price)} · você recebe ${brl(l.net)}`}
          </summary>
          <div style={{ marginTop: 10 }}><PriceBox kind={l.kind} price={l.price} feePct={l.fee_pct} perspective="space" /></div>
        </details>
        {l.status === 'aberta' && (
          <div className="row">
            <Link to={`/vagas/${id}/editar`} className="btn btn-sm grow">Editar</Link>
            <button className="btn-sm btn-danger grow" onClick={cancel}>{confirmCancel ? 'Toque de novo para cancelar' : 'Cancelar vaga'}</button>
          </div>
        )}
      </div>

      {l.status !== 'aberta' ? (
        <div className="notice">Esta vaga está {STATUS[l.status].toLowerCase()}. Veja os detalhes em <Link to="/matches">Matches</Link>.</div>
      ) : (
        <>
          <div className="row between">
            <h2 style={{ margin: 0 }}>{l.kind === 'plantao' ? 'Profissionais compatíveis' : 'Interessados e próximos'} <span className="muted" style={{ fontWeight: 400 }}>{items.length}</span></h2>
            <div className="row" style={{ gap: 6 }}>
              <button className={'icon-btn' + (view === 'cards' ? ' btn-dark' : '')} style={{ width: 38, height: 38 }} onClick={() => setView('cards')} aria-label="Cartões"><Icon name="cards" size={18} /></button>
              <button className={'icon-btn' + (view === 'map' ? ' btn-dark' : '')} style={{ width: 38, height: 38 }} onClick={() => setView('map')} aria-label="Mapa"><Icon name="map" size={18} /></button>
            </div>
          </div>
          {items.length === 0 ? (
            <Empty icon="clock" title="Nenhum profissional novo compatível por enquanto">
              <p className="small">Quem curtir sua vaga aparece aqui primeiro. Aumentar o valor ou marcar como urgente atrai mais gente.</p>
            </Empty>
          ) : view === 'cards' ? (
            <>
              <div className="deck">
                {items[1] && <div className="swipe-card behind"><ProCardContent p={items[1]} listing={l} feePct={l.fee_pct} /></div>}
                <SwipeCard key={top.id} onSwipe={(dir) => swipe(top, dir)}>
                  <ProCardContent p={top} listing={l} feePct={l.fee_pct} />
                </SwipeCard>
              </div>
              <div className="actions">
                <button className="round nope" onClick={() => swipe(top, 'pass')} aria-label="Passar"><Icon name="x" size={26} stroke={2.2} /></button>
                <Link className="btn round small" to={`/profissional/${top.id}`} aria-label="Ver currículo"><Icon name="file" size={20} /></Link>
                <button className="round like" onClick={() => swipe(top, 'like')} aria-label="Tenho interesse"><Icon name="heart" size={30} style={{ fill: '#fff' }} /></button>
              </div>
              <p className="center small muted">Primeiro quem curtiu sua vaga, depois do mais próximo para o mais distante.</p>
            </>
          ) : (
            <div className="mapwrap">
              <MapView className="map" center={{ lat: me.profile.lat, lng: me.profile.lng }} points={points} selectedId={sel?.id} onSelect={onSelect} />
              {sel && (
                <div className="sheet">
                  <div className="grab" />
                  <div className="row" style={{ gap: 12 }}>
                    <Avatar name={sel.name} />
                    <div className="grow">
                      <div style={{ fontWeight: 600 }}>{sel.name}</div>
                      <div className="small muted">{sel.specialties.join(', ')} · ≈ {km(sel.distance_km)}</div>
                    </div>
                    {sel.pro_interested && <span className="chip ok"><Icon name="heart" size={12} /> Curtiu</span>}
                  </div>
                  <div className="row" style={{ marginTop: 12 }}>
                    <button className="grow" onClick={() => swipe(sel, 'pass')}>Passar</button>
                    <button className="grow btn-primary" onClick={() => swipe(sel, 'like')}><Icon name="heart" size={18} /> Interesse</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {matchPop && (
        <Modal onClose={() => setMatchPop(null)}>
          <div className="match-pop stack">
            <div className="big"><Icon name="heart" size={40} style={{ fill: 'currentColor' }} /></div>
            <h2>Deu match!</h2>
            <p className="muted">{matchPop.p.name} também tem interesse nesta vaga. Converse e confirme {l.kind === 'plantao' ? 'o plantão' : 'a reserva'}.</p>
            <button className="btn-dark btn-block btn-lg" onClick={() => navigate(`/matches/${matchPop.id}`)}>Abrir conversa</button>
            <button className="btn-block" onClick={() => setMatchPop(null)}>Continuar</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
