import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, brl, dateBR, km } from '../api.js';
import { useApp } from '../App.jsx';
import { professionLabel } from '../shared/catalog.js';
import { SwipeCard, ProCardContent, MapView, Modal, PriceBox, KindTile, Empty, Avatar, ReasonModal } from '../components.jsx';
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

  const [requests, setRequests] = useState([]);
  useEffect(() => {
    api(`/listings/${id}/candidates`).then(setData).catch((e) => setError(e.message));
    api('/matches').then((r) => setRequests(r.items.filter((m) => String(m.listing.id) === String(id) && m.status !== 'cancelado'))).catch(() => {});
  }, [id]);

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
  const cancel = async (reason) => {
    try {
      await api(`/listings/${id}/cancel`, { method: 'POST', body: { reason } });
      toast(data.listing.kind === 'plantao' ? 'Vaga cancelada.' : 'Horário cancelado.');
      navigate('/vagas');
    } catch (e) {
      toast(e.message);
    }
  };
  const share = async () => {
    const l = data.listing;
    const url = `${window.location.origin}/v/${l.id}`;
    const text = `${l.urgent ? 'URGENTE: ' : ''}${l.title} · ${dateBR(l.date)}, ${l.start_time}–${l.end_time} · ${l.kind === 'plantao' ? `profissional recebe ${brl(l.net)}` : `${brl(l.price)} o turno`}. Candidate-se pelo Plantonistas: ${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/v/${data.listing.id}`); toast('Link copiado.'); } catch { toast('Não foi possível copiar o link.'); }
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
      <button type="button" className="btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/vagas'))}><Icon name="back" size={16} /> Voltar</button>
      <div className="card stack">
        <div className="row" style={{ gap: 12 }}>
          <KindTile kind={l.kind} urgent={l.urgent} />
          <div className="grow">
            <h2 style={{ margin: 0 }}>{l.title}</h2>
            <div className="small muted">{dateBR(l.date)} · {l.start_time}–{l.end_time} · {professionLabel(l.profession)}{l.specialty ? ` · ${l.specialty}` : ''}</div>
          </div>
          <span className={'chip ' + (l.status === 'aberta' ? 'ok' : 'gray')}>{STATUS[l.status]}</span>
        </div>
        <PriceBox kind={l.kind} price={l.price} feePct={l.fee_pct} perspective="space" />
        {l.status === 'aberta' && (
          <>
            <div className="row">
              <button className="btn-sm btn-primary grow" onClick={share}><Icon name="share" size={16} /> Enviar no WhatsApp</button>
              <button className="btn-sm" onClick={copyLink}>Copiar link</button>
            </div>
            <div className="row">
              <Link to={`/vagas/${id}/editar`} className="btn btn-sm grow">Editar</Link>
              <Link to={`/vagas/nova?copiar=${id}`} className="btn btn-sm grow">Duplicar</Link>
              <button className="btn-sm btn-danger grow" onClick={() => setConfirmCancel(true)}>Cancelar {l.kind === 'plantao' ? 'vaga' : 'horário'}</button>
            </div>
          </>
        )}
        {confirmCancel && (
          <ReasonModal
            title={`Cancelar ${l.kind === 'plantao' ? 'esta vaga' : 'este horário'}?`}
            text="Quem demonstrou interesse ou já tinha combinado com você será avisado na conversa, com o motivo."
            confirmLabel={`Cancelar ${l.kind === 'plantao' ? 'vaga' : 'horário'}`}
            options={['Agenda mudou', 'Já cobrimos de outra forma', 'Erro na publicação']}
            onClose={() => setConfirmCancel(false)}
            onConfirm={cancel}
          />
        )}
      </div>

      {l.status !== 'aberta' ? (
        <div className="notice">{l.kind === 'plantao' ? 'Esta vaga está' : 'Este horário está'} {STATUS[l.status].toLowerCase()}. Veja os detalhes em <Link to="/matches">{l.kind === 'plantao' ? 'Matches' : 'Reservas'}</Link>.</div>
      ) : l.kind === 'sala' ? (
        <>
          <h2 style={{ margin: 0 }}>Pedidos de reserva <span className="muted" style={{ fontWeight: 400 }}>{requests.length}</span></h2>
          {requests.length === 0 ? (
            <Empty icon="clock" title="Nenhum pedido por enquanto">
              <p className="small">Quando um profissional pedir este horário, o pedido aparece aqui para você aprovar. Envie o link pelo WhatsApp para divulgar.</p>
            </Empty>
          ) : (
            <div className="rows">
              {requests.map((m) => (
                <Link key={m.id} to={`/matches/${m.id}`} className="rowcard">
                  <Avatar name={m.pro.name} />
                  <div className="grow">
                    <div className="title">{m.pro.name}</div>
                    <div className="small muted">{professionLabel(m.pro.profession)} · {m.pro.council}-{m.pro.reg_uf} {m.pro.verified ? 'verificado' : 'em análise'}</div>
                  </div>
                  <span className={'chip ' + (m.status === 'match' ? 'warn' : 'ok')}>{m.status === 'match' ? 'Aprovar' : 'Confirmada'}</span>
                </Link>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="row between">
            <h2 style={{ margin: 0 }}>{l.kind === 'plantao' ? 'Profissionais compatíveis' : 'Interessados e próximos'} <span className="muted" style={{ fontWeight: 400 }}>{items.length}</span></h2>
            <div className="row" style={{ gap: 6 }}>
              <button className={'icon-btn' + (view === 'cards' ? ' btn-dark' : '')} onClick={() => setView('cards')} aria-label="Cartões" aria-pressed={view === 'cards'}><Icon name="cards" size={18} /></button>
              <button className={'icon-btn' + (view === 'map' ? ' btn-dark' : '')} onClick={() => setView('map')} aria-label="Mapa" aria-pressed={view === 'map'}><Icon name="map" size={18} /></button>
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
