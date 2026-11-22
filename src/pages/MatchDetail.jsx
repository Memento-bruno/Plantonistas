import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, brl, dateBR } from '../api.js';
import { useApp } from '../App.jsx';
import { professionLabel, spaceTypeLabel } from '../shared/catalog.js';
import { Avatar, Stars, RatingChip, VerifiedChip, ReasonModal, Modal, CANCEL_POLICY } from '../components.jsx';
import { MATCH_STATUS } from './Matches.jsx';
import Icon from '../icons.jsx';

const hm = (ts) => new Date(ts.replace(' ', 'T') + 'Z').toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const CRITERIA = {
  'pro-plantao': ['Pagamento em dia', 'Estrutura', 'Equipe'],
  'pro-sala': ['Limpeza', 'Estrutura', 'Fiel ao anúncio'],
  'space-plantao': ['Pontualidade', 'Postura', 'Técnica'],
  'space-sala': ['Pontualidade', 'Cuidado com a sala', 'Cumpriu as regras'],
};
const CHECKOUT = {
  plantao: ['Pendências passadas à equipe', 'Prontuários e registros concluídos', 'Sala e materiais organizados'],
  sala: ['Sala limpa e organizada', 'Equipamentos desligados', 'Resíduos descartados no local certo'],
  // Consultório odontológico: itens de biossegurança exigidos pela vigilância sanitária.
  odonto: ['Instrumentais lavados e encaminhados à esterilização', 'Perfurocortantes no coletor rígido', 'Superfícies e cadeira desinfetadas'],
};

export default function MatchDetail() {
  const { id } = useParams();
  const { me, toast } = useApp();
  const [m, setM] = useState(null);
  const [error, setError] = useState(null);
  const [text, setText] = useState('');
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [paying, setPaying] = useState(false);
  const [crit, setCrit] = useState({});
  const [checkout, setCheckout] = useState(null); // itens marcados na passagem
  const [note, setNote] = useState('');
  const [handing, setHanding] = useState(false);
  const [busy, setBusy] = useState(false);
  const chatRef = useRef(null);
  const chatCard = useRef(null);
  const isPro = me.user.role === 'pro';

  const load = () => api(`/matches/${id}`).then((r) => { setM(r); if (r.my_rating) setStars(r.my_rating); setCrit(r.my_criteria || {}); }).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    const t = setInterval(() => api(`/matches/${id}`).then(setM).catch(() => {}), 4000);
    return () => clearInterval(t);
  }, [id]);
  useEffect(() => { chatRef.current?.scrollTo(0, chatRef.current.scrollHeight); }, [m?.messages?.length]);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    const body = text;
    setText('');
    await api(`/matches/${id}/messages`, { method: 'POST', body: { body } }).catch((err) => toast(err.message));
    load();
  };
  const act = async (path, msg, body) => {
    try {
      await api(`/matches/${id}/${path}`, { method: 'POST', body });
      toast(msg);
      load();
    } catch (e) {
      toast(e.message);
    }
  };
  const rate = async (n, withComment) => {
    setStars(n);
    try {
      await api(`/matches/${id}/rate`, { method: 'POST', body: { stars: n, comment: withComment ? comment.trim() : undefined } });
      toast(withComment ? 'Comentário enviado. Obrigado!' : 'Avaliação enviada. Obrigado!');
      if (withComment) setComment('');
    } catch (e) {
      toast(e.message);
    }
  };
  const rateCrit = async (k, v) => {
    const next = { ...crit, [k]: v };
    setCrit(next);
    const vals = Object.values(next);
    const overall = stars || Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    setStars(overall);
    await api(`/matches/${id}/rate`, { method: 'POST', body: { stars: overall, criteria: next } }).catch((e) => toast(e.message));
  };
  // Check-in confere a posição do aparelho com o endereço do local.
  const checkin = () => {
    setBusy(true);
    const go = async (pos) => {
      await act('checkin', 'Check-in feito. O espaço foi avisado.', pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude } : {});
      setBusy(false);
    };
    if (!navigator.geolocation) return go(null);
    navigator.geolocation.getCurrentPosition(go, () => go(null), { enableHighAccuracy: true, timeout: 8000 });
  };
  const doCheckout = async () => {
    await act('checkout', 'Check-out feito.', { checklist: checkout, note: note.trim() || undefined });
    setCheckout(null);
    setNote('');
  };
  const handoffDecide = async (body, msg) => {
    try {
      await api(`/handoffs/${m.handoff.id}/decide`, { method: 'POST', body });
      toast(msg);
      load();
    } catch (e) {
      toast(e.message);
    }
  };
  const cancel = async (reason) => {
    try {
      const r = await api(`/matches/${id}/cancel`, { method: 'POST', body: { reason } });
      toast(r.reopened ? (isPro ? 'Cancelado. O espaço foi avisado.' : 'Cancelado. O profissional foi avisado e a vaga foi reaberta.') : 'Cancelado. A outra parte foi avisada.');
      setCancelling(false);
      load();
    } catch (e) {
      toast(e.message);
    }
  };

  if (error) return <div className="error">{error}</div>;
  if (!m) return <div className="empty">Carregando…</div>;
  const l = m.listing;
  const other = isPro ? m.space : m.pro;
  const [label, cls] = MATCH_STATUS[m.status];
  const isPlantao = l.kind === 'plantao';
  const open = m.status !== 'cancelado';
  const thing = isPlantao ? 'plantão' : 'reserva';
  const confirmed = m.status === 'confirmado';
  const endsLabel = new Date(m.ends_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const critKeys = CRITERIA[`${isPro ? 'pro' : 'space'}-${l.kind}`];
  const isOdonto = (l.room?.equipment || []).some((x) => /odonto|autoclave/i.test(x));
  const checkItems = [...CHECKOUT[l.kind], ...(isOdonto ? CHECKOUT.odonto : [])];
  const started = new Date() >= new Date(m.starts_at);
  const h = m.handoff;
  const policy = CANCEL_POLICY[m.space.policy?.cancel || 'moderada'];
  const mapsUrl = m.space.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${m.space.address}, ${m.space.city_label || ''}`)}` : null;

  return (
    <div className="stack">
      <Link to="/matches" className="btn btn-sm"><Icon name="back" size={16} /> Matches</Link>
      <div className="card stack">
        <div className="row" style={{ gap: 12 }}>
          <Avatar name={other.name} space={isPro} lg />
          <div className="grow">
            <h2 style={{ margin: 0 }}>{other.name}</h2>
            <div className="small muted">{isPro ? spaceTypeLabel(other.space_type) : `${professionLabel(other.profession)} · ${other.council} ${other.reg_number}/${other.reg_uf}`}</div>
            <div className="row wrap" style={{ marginTop: 6, gap: 6 }}><RatingChip rating={other.rating} /><VerifiedChip verified={other.verified} /></div>
          </div>
        </div>

        {open && (
          <div className="quick">
            <a href={other.phone ? `tel:${other.phone}` : undefined} className="on"><Icon name="phone" size={18} />Ligar</a>
            <button type="button" onClick={() => chatCard.current?.scrollIntoView({ behavior: 'smooth' })}><Icon name="chat" size={18} />Mensagem</button>
            {mapsUrl ? <a href={mapsUrl} target="_blank" rel="noreferrer"><Icon name="map" size={18} />Mapa</a> : <button type="button" disabled><Icon name="map" size={18} />Mapa</button>}
            <a href={`mailto:${other.email}`}><Icon name="send" size={18} />E-mail</a>
          </div>
        )}

        <div className="row between">
          <span className={'chip ' + cls}>{label}{m.via_urgent ? ' · aceite urgente' : ''}</span>
          <span className="small muted">{isPlantao ? 'Plantão' : 'Sala'}</span>
        </div>
        <div className="rowcard flat" style={{ boxShadow: 'none', cursor: 'default' }}>
          <div className={'tile' + (isPlantao ? '' : ' sala')}><Icon name={isPlantao ? 'steth' : 'door'} /></div>
          <div className="grow">
            <div className="title">{l.title}</div>
            <div className="small muted row" style={{ gap: 10 }}>
              <span className="row" style={{ gap: 4 }}><Icon name="calendar" size={14} /> {dateBR(l.date)}</span>
              <span className="row" style={{ gap: 4 }}><Icon name="clock" size={14} /> {l.start_time}–{l.end_time}</span>
            </div>
            {open && m.space.address && <div className="small muted row" style={{ gap: 4 }}><Icon name="pin" size={14} /> {m.space.address}{m.space.city_label ? `, ${m.space.city_label}` : ''}</div>}
          </div>
        </div>

        <div className="price">
          <div className="line"><span>{isPlantao ? (isPro ? 'Clínica paga' : 'Você paga') : (isPro ? 'Você paga' : 'Preço do turno')}</span><span>{brl(m.price.agreed)}</span></div>
          <div className="line muted"><span>Taxa da plataforma ({m.price.fee_pct}%)</span><span>− {brl(m.price.fee_value)}</span></div>
          <div className="line total">
            <span>{isPlantao ? (isPro ? 'Você recebe' : 'Profissional recebe') : (isPro ? 'Locador recebe' : 'Você recebe')}</span>
            <span>{brl(m.price.net)}</span>
          </div>
        </div>
        {['confirmado', 'concluido'].includes(m.status) && (() => {
          const iPay = (m.payment.payer === 'pro') === isPro;
          const st = m.payment.status;
          const [txt, cls] = { pendente: ['Pagamento pendente', 'warn'], atrasado: ['Pagamento atrasado', 'urgent'], retido: ['Pago e retido pela plataforma', 'ok'], repassado: ['Pago e repassado', 'ok'] }[st] || ['', 'gray'];
          return (
            <div className="sheetbox">
              <div className="row between"><span className="k">Pagamento por PIX (simulado)</span><span className={'chip ' + cls}>{txt}</span></div>
              {['pendente', 'atrasado'].includes(st) && iPay && (
                paying ? (
                  <div className="stack" style={{ gap: 8 }}>
                    <div className="small">PIX copia e cola de <strong>{brl(m.price.agreed)}</strong>:</div>
                    <code className="pixcode">00020126580014br.gov.bcb.pix0136plantonistas-demo-{m.id}5204000053039865802BR5912PLANTONISTAS6009SAO PAULO6304DEMO</code>
                    <button className="btn-dark btn-block" onClick={async () => { await act('pay', 'Pagamento registrado. O valor fica retido até a conclusão.'); setPaying(false); }}>Já paguei</button>
                  </div>
                ) : <button className="btn-primary btn-block" onClick={() => setPaying(true)}><Icon name="money" size={18} /> Pagar {brl(m.price.agreed)} por PIX</button>
              )}
              {['pendente', 'atrasado'].includes(st) && !iPay && <p className="small muted" style={{ margin: 0 }}>{other.name} ainda não pagou. O valor fica retido na plataforma e é repassado a você depois da conclusão.</p>}
              {st === 'retido' && <p className="small muted" style={{ margin: 0 }}>O valor está guardado na plataforma e é repassado {iPay ? `a ${other.name}` : 'a você'} depois da conclusão.</p>}
              {st === 'repassado' && <p className="small muted" style={{ margin: 0 }}>{iPay ? `${other.name} recebeu` : 'Você recebeu'} {brl(m.price.net)}.</p>}
            </div>
          );
        })()}
        {confirmed && (
          <div className="sheetbox">
            <div className="row between">
              <span className="k">Presença</span>
              <span className={'chip ' + (m.checkout_at ? 'ok' : m.checkin_at ? 'ok' : 'gray')}>
                {m.checkout_at ? `Entrada ${hm(m.checkin_at)} · saída ${hm(m.checkout_at)}` : m.checkin_at ? `Check-in às ${hm(m.checkin_at)}` : 'Sem check-in'}
              </span>
            </div>
            {isPro && !m.checkin_at && !m.ended && <button className="btn-dark btn-block" disabled={busy} onClick={checkin}><Icon name="pin" size={18} /> {busy ? 'Conferindo sua localização…' : 'Fazer check-in no local'}</button>}
            {isPro && !m.checkin_at && !m.ended && <p className="tiny muted" style={{ margin: 0 }}>Abre 1 hora antes do início e funciona a até 500 m do endereço. Nas contas de demonstração a distância não é conferida.</p>}
            {isPro && m.checkin_at && !m.checkout_at && <button className="btn-block" onClick={() => setCheckout([])}><Icon name="check" size={18} /> Fazer check-out</button>}
            {!isPro && !m.checkin_at && <p className="small muted" style={{ margin: 0 }}>{other.name} ainda não registrou a chegada.</p>}
            {!isPro && !m.checkin_at && started && <button className="btn-sm btn-danger" onClick={() => act('no-show', isPlantao ? 'Falta registrada. A vaga foi reaberta como urgente.' : 'Falta registrada.')}>Não compareceu</button>}
          </div>
        )}
        {h && (
          <div className="sheetbox">
            <div className="row between"><span className="k">Repasse a um colega</span><span className={'chip ' + (h.status === 'aceito' ? 'warn' : 'gray')}>{h.status === 'aceito' ? 'Aguardando aprovação' : 'Procurando substituto'}</span></div>
            {h.to ? (
              <div className="small">
                <strong>{h.to.name}</strong> · {h.to.council} {h.to.reg_number}/{h.to.reg_uf}{h.to.verified ? ' · verificado' : ''}{h.to.rating?.avg ? ` · ${String(h.to.rating.avg).replace('.', ',')}★` : ''}
                {!isPro && <> · <Link to={`/profissional/${h.to.id}`}>ver currículo</Link></>}
              </div>
            ) : <p className="small muted" style={{ margin: 0 }}>{isPro ? 'Os colegas compatíveis foram avisados. Você segue responsável pelo plantão até o espaço aprovar o substituto.' : `${other.name} segue responsável pelo plantão até você aprovar um substituto.`}</p>}
            {!isPro && h.status === 'aceito' && (
              <div className="row">
                <button className="grow" onClick={() => handoffDecide({ approve: false }, 'Substituição recusada.')}>Recusar</button>
                <button className="grow btn-dark" onClick={() => handoffDecide({ approve: true }, 'Substituição aprovada. O plantão passou para o colega.')}>Aprovar substituto</button>
              </div>
            )}
            {isPro && h.from_pro === me.user.id && <button className="btn-sm btn-ghost" onClick={() => handoffDecide({ cancel: true }, 'Repasse cancelado. O plantão continua com você.')}>Desistir do repasse</button>}
          </div>
        )}
        {!isPlantao && open && (
          <p className="small muted" style={{ margin: 0 }}>
            Cancelamento {policy[0].toLowerCase()}: {policy[1]}{m.space.policy?.deposit > 0 ? ` Caução de ${brl(m.space.policy.deposit)}.` : ''}{m.terms_accepted_at ? ` Termo de cessão aceito em ${new Date(m.terms_accepted_at.replace(' ', 'T') + 'Z').toLocaleDateString('pt-BR')}.` : ''}
          </p>
        )}
        {false && <p className="small muted row" style={{ gap: 6, alignItems: 'flex-start' }}><Icon name="shield" size={16} /> Valor travado. Na versão final, o pagamento fica retido na plataforma e é liberado via PIX após o {isPlantao ? 'plantão' : 'uso da sala'}.</p>}
        {m.status === 'match' && !isPro && (
          <button className="btn-dark btn-block btn-lg" onClick={() => act('confirm', isPlantao ? 'Plantão confirmado!' : 'Reserva confirmada!')}>
            <Icon name="check" /> {isPlantao ? 'Confirmar plantão' : 'Aprovar reserva'}
          </button>
        )}
        {m.status === 'match' && isPro && <div className="notice small">{isPlantao ? 'Aguardando o espaço confirmar. Combine os detalhes pelo chat.' : 'Pedido enviado. Aguardando o locador aprovar a reserva.'}</div>}
        {confirmed && !m.ended && <div className="notice small">Concluir e avaliar ficam disponíveis depois do fim do {isPlantao ? 'plantão' : 'horário reservado'} ({endsLabel}).</div>}
        {confirmed && m.ended && !isPro && <button className="btn-block" onClick={() => act('complete', 'Marcado como concluído.')}>Marcar como concluído</button>}
        {['confirmado', 'concluido'].includes(m.status) && m.ended && (
          <div className="stack" style={{ gap: 8 }}>
            <div className="row between">
              <span className="small">Avalie {isPro ? 'o espaço' : 'o profissional'}</span>
              <Stars value={stars} onChange={(n) => rate(n)} />
            </div>
            <div className="critgrid">
              {critKeys.map((k) => (
                <div key={k} className="row between"><span className="small muted">{k}</span><Stars value={crit[k] || 0} onChange={(n) => rateCrit(k, n)} /></div>
              ))}
            </div>
            {stars > 0 && (
              <form className="composer" onSubmit={(e) => { e.preventDefault(); if (comment.trim()) rate(stars, true); }}>
                <input className="grow" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} aria-label="Comentário da avaliação" placeholder="Comentário (opcional)" />
                <button className="btn-sm" disabled={!comment.trim()}>Enviar</button>
              </form>
            )}
          </div>
        )}
        <div className="row between">
          {!isPro ? <Link to={`/profissional/${m.pro.id}`} className="small row" style={{ gap: 4 }}><Icon name="file" size={15} /> Ver currículo</Link> : <span />}
          {isPro && isPlantao && confirmed && !started && !h && <button className="btn-sm btn-ghost" onClick={() => setHanding(true)}><Icon name="users" size={15} /> Repassar a um colega</button>}
          {['match', 'confirmado'].includes(m.status) && (
            <button className="btn-sm btn-ghost btn-danger" onClick={() => setCancelling(true)}>Cancelar {confirmed ? thing : isPlantao ? 'match' : 'pedido'}</button>
          )}
        </div>
      </div>

      <div className="card stack" ref={chatCard}>
        <h3>Conversa</h3>
        <div className="chat" ref={chatRef}>
          {m.messages.length === 0 && <p className="small muted center">Diga olá e combine os detalhes.</p>}
          {m.messages.map((msg) => (
            <div key={msg.id} className={'bubble' + (msg.sender_id === me.user.id ? ' me' : '')}>
              {msg.body}
              <div className="t">{new Date(msg.created_at.replace(' ', 'T') + 'Z').toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</div>
            </div>
          ))}
        </div>
        {open && (
          <form className="composer" onSubmit={send}>
            <input className="grow" value={text} onChange={(e) => setText(e.target.value)} aria-label="Mensagem" placeholder="Escreva uma mensagem" />
            <button className="btn-primary" aria-label="Enviar"><Icon name="send" size={18} /></button>
          </form>
        )}
      </div>

      {checkout && (
        <Modal onClose={() => setCheckout(null)}>
          <div className="stack">
            <h2 style={{ margin: 0 }}>Check-out</h2>
            <p className="small muted" style={{ margin: 0 }}>{isPlantao ? 'Confira a passagem do plantão antes de sair.' : 'Confira a devolução da sala antes de sair.'} O espaço recebe este registro na conversa.</p>
            {checkItems.map((it) => (
              <label key={it} className="row small" style={{ gap: 8, alignItems: 'flex-start' }}>
                <input type="checkbox" style={{ width: 'auto', marginTop: 3 }} checked={checkout.includes(it)} onChange={(e) => setCheckout((c) => (e.target.checked ? [...c, it] : c.filter((x) => x !== it)))} />
                <span>{it}</span>
              </label>
            ))}
            <label className="field">Observações (opcional)
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={400} placeholder={isPlantao ? 'Pendências, pacientes em observação…' : 'Algo quebrado ou faltando?'} />
            </label>
            <div className="row">
              <button className="grow" onClick={() => setCheckout(null)}>Voltar</button>
              <button className="grow btn-dark" disabled={checkout.length < checkItems.length} onClick={doCheckout}>Confirmar saída</button>
            </div>
          </div>
        </Modal>
      )}
      {handing && (
        <Modal onClose={() => setHanding(false)}>
          <div className="stack">
            <h2 style={{ margin: 0 }}>Repassar este plantão?</h2>
            <p className="small muted" style={{ margin: 0 }}>Colegas da mesma profissão, verificados e sem choque de horário recebem o pedido. Quem aceitar precisa ser aprovado por {other.name}. Até lá o plantão continua sendo seu. O valor combinado não muda.</p>
            <label className="field">Recado para os colegas (opcional)
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Ex.: imprevisto familiar, plantão tranquilo" />
            </label>
            <div className="row">
              <button className="grow" onClick={() => setHanding(false)}>Voltar</button>
              <button className="grow btn-dark" onClick={async () => {
                try {
                  const r = await api(`/matches/${id}/handoff`, { method: 'POST', body: { note: note.trim() } });
                  toast(r.notified ? `Pedido enviado a ${r.notified} ${r.notified === 1 ? 'colega' : 'colegas'}.` : 'Pedido aberto. Nenhum colega compatível por perto agora.');
                  setHanding(false); setNote(''); load();
                } catch (e) { toast(e.message); }
              }}>Pedir repasse</button>
            </div>
          </div>
        </Modal>
      )}
      {cancelling && (
        <ReasonModal
          title={`Cancelar ${confirmed ? `${isPlantao ? 'o' : 'a'} ${thing} confirmad${isPlantao ? 'o' : 'a'}` : isPlantao ? 'o match' : 'o pedido'}?`}
          text={confirmed
            ? (isPro
              ? `${other.name} vai receber o aviso com o motivo${isPlantao ? ' e a vaga volta como urgente para outro profissional' : ' e o horário volta a ficar disponível'}. Cancelamentos em cima da hora prejudicam sua reputação.`
              : `${other.name} vai receber o aviso com o motivo e ${isPlantao ? 'a vaga é reaberta como urgente' : 'o horário volta a ficar disponível'}.`)
            : `${other.name} vai receber o aviso com o motivo e a conversa será encerrada.`}
          confirmLabel={`Cancelar ${confirmed ? thing : isPlantao ? 'match' : 'pedido'}`}
          options={isPro ? ['Imprevisto pessoal', 'Problema de saúde', 'Conflito de agenda'] : ['Agenda mudou', 'Já cobrimos de outra forma', 'Erro na publicação']}
          onClose={() => setCancelling(false)}
          onConfirm={cancel}
        />
      )}
    </div>
  );
}
