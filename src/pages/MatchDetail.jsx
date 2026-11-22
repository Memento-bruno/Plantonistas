import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, brl, dateBR } from '../api.js';
import { useApp } from '../App.jsx';
import { professionLabel, spaceTypeLabel } from '../shared/catalog.js';
import { Avatar, Stars, RatingChip } from '../components.jsx';
import { MATCH_STATUS } from './Matches.jsx';

export default function MatchDetail() {
  const { id } = useParams();
  const { me, toast } = useApp();
  const [m, setM] = useState(null);
  const [error, setError] = useState(null);
  const [text, setText] = useState('');
  const [stars, setStars] = useState(0);
  const chatRef = useRef(null);
  const isPro = me.user.role === 'pro';

  const load = () => api(`/matches/${id}`).then((r) => { setM(r); if (r.my_rating) setStars(r.my_rating); }).catch((e) => setError(e.message));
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
  const act = async (path, msg) => {
    try {
      await api(`/matches/${id}/${path}`, { method: 'POST' });
      toast(msg);
      load();
    } catch (e) {
      toast(e.message);
    }
  };
  const rate = async (n) => {
    setStars(n);
    await api(`/matches/${id}/rate`, { method: 'POST', body: { stars: n } });
    toast('Avaliação enviada. Obrigado!');
  };

  if (error) return <div className="error">{error}</div>;
  if (!m) return <div className="empty">Carregando…</div>;
  const l = m.listing;
  const other = isPro ? m.space : m.pro;
  const [label, cls] = MATCH_STATUS[m.status];
  const isPlantao = l.kind === 'plantao';

  return (
    <div className="stack">
      <Link to="/matches" className="small">← Matches</Link>
      <div className="card stack">
        <div className="row">
          <Avatar name={other.name} space={isPro} />
          <div className="grow">
            <h2 style={{ margin: 0 }}>{other.name}</h2>
            <div className="small muted">{isPro ? spaceTypeLabel(other.space_type) : `${professionLabel(other.profession)} · ${other.council} ${other.reg_number}/${other.reg_uf}`}</div>
            <div className="row" style={{ marginTop: 4 }}><RatingChip rating={other.rating} />{other.verified ? <span className="chip ok">✔ Verificado</span> : null}</div>
          </div>
        </div>
        <span className={'chip ' + cls} style={{ alignSelf: 'flex-start' }}>{label}{m.via_urgent ? ' · aceite urgente' : ''}</span>
        <dl className="kv">
          <dt>{isPlantao ? 'Plantão' : 'Sala'}</dt><dd>{l.title}</dd>
          <dt>Quando</dt><dd>{dateBR(l.date)} · {l.start_time}–{l.end_time}</dd>
          {m.status !== 'cancelado' && (
            <>
              {m.space.address && <><dt>Endereço</dt><dd>{m.space.address}{m.space.city_label ? `, ${m.space.city_label}` : ''}</dd></>}
              <dt>Telefone</dt><dd><a href={`tel:${other.phone}`}>{other.phone || '—'}</a></dd>
              <dt>E-mail</dt><dd><a href={`mailto:${other.email}`}>{other.email}</a></dd>
            </>
          )}
        </dl>
        <div className="price">
          <div className="line"><span>{isPlantao ? (isPro ? 'Clínica paga' : 'Você paga') : (isPro ? 'Você paga' : 'Preço do turno')}</span><span>{brl(m.price.agreed)}</span></div>
          <div className="line muted"><span>Taxa da plataforma ({m.price.fee_pct}%)</span><span>− {brl(m.price.fee_value)}</span></div>
          <div className="line total">
            <span>{isPlantao ? (isPro ? 'Você recebe' : 'Profissional recebe') : (isPro ? 'Locador recebe' : 'Você recebe')}</span>
            <span>{brl(m.price.net)}</span>
          </div>
        </div>
        {m.status === 'confirmado' && <p className="small muted">💳 Valor travado. Na versão final, o pagamento fica retido na plataforma e é liberado via PIX após o plantão.</p>}
        {m.status === 'match' && !isPro && (
          <button className="btn-primary btn-block" onClick={() => act('confirm', isPlantao ? 'Plantão confirmado!' : 'Reserva confirmada!')}>
            ✔ Confirmar {isPlantao ? 'plantão' : 'reserva'} com {other.name}
          </button>
        )}
        {m.status === 'match' && isPro && <div className="notice small">Aguardando o espaço confirmar. Combine os detalhes pelo chat.</div>}
        {m.status === 'confirmado' && !isPro && <button className="btn-block" onClick={() => act('complete', 'Marcado como concluído.')}>Marcar como concluído</button>}
        {['confirmado', 'concluido'].includes(m.status) && (
          <div className="row between">
            <span className="small">Avalie {isPro ? 'o espaço' : 'o profissional'}:</span>
            <Stars value={stars} onChange={rate} />
          </div>
        )}
        {['match', 'confirmado'].includes(m.status) && (
          <button className="btn-sm btn-danger" onClick={() => act('cancel', 'Cancelado.')}>Cancelar {m.status === 'confirmado' ? 'plantão' : 'match'}</button>
        )}
        {!isPro && <Link to={`/profissional/${m.pro.id}`} className="small">Ver currículo completo →</Link>}
      </div>

      <div className="card stack">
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
        {m.status !== 'cancelado' && (
          <form className="row" onSubmit={send}>
            <input className="grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva uma mensagem" />
            <button className="btn-primary">Enviar</button>
          </form>
        )}
      </div>
    </div>
  );
}
