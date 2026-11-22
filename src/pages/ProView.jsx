import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, brl, km } from '../api.js';
import { professionLabel } from '../shared/catalog.js';
import { Avatar, RatingChip, VerifiedChip, CriteriaList } from '../components.jsx';
import Icon from '../icons.jsx';
import { DocList } from './Documents.jsx';
import { useApp } from '../App.jsx';

export default function ProView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);
  const { toast, me } = useApp();
  const isSpace = me.user.role === 'space';
  const fav = async () => {
    try {
      const r = await api(`/pros/${id}/favorite`, { method: 'POST', body: { favorite: !p.favorite } });
      setP({ ...p, favorite: r.favorite });
      toast(r.favorite ? 'Adicionado à equipe fixa. Suas vagas chegam primeiro para este profissional.' : 'Removido da equipe fixa.');
    } catch (e) { toast(e.message); }
  };
  useEffect(() => { api(`/pros/${id}`).then(setP).catch((e) => setError(e.message)); }, [id]);
  if (error) return <div className="error">{error}</div>;
  if (!p) return <div className="empty">Carregando…</div>;
  return (
    <div className="stack">
      <button className="btn-sm" onClick={() => navigate(-1)}><Icon name="back" size={16} /> Voltar</button>
      <div className="card stack center">
        <div style={{ display: 'flex', justifyContent: 'center' }}><Avatar name={p.name} lg /></div>
        <div>
          <h1 style={{ margin: 0 }}>{p.name}</h1>
          <div className="muted">{professionLabel(p.profession)} · {p.council} {p.reg_number}/{p.reg_uf}</div>
        </div>
        <div className="row wrap" style={{ justifyContent: 'center', gap: 6 }}>
          <RatingChip rating={p.rating} />
          <VerifiedChip verified={p.verified} label={`${p.council}-${p.reg_uf} verificado`} />
        </div>
        <div className="chips" style={{ justifyContent: 'center' }}>{p.specialties.map((s) => <span key={s} className="chip">{s}</span>)}</div>
        {p.bio && <p className="small">{p.bio}</p>}
        {isSpace && <button className={p.favorite ? 'btn-block' : 'btn-dark btn-block'} onClick={fav}><Icon name="star" size={18} /> {p.favorite ? 'Na sua equipe fixa (remover)' : 'Adicionar à equipe fixa'}</button>}
      </div>
      <div className="card stack">
        <h3 style={{ margin: 0 }}>Histórico na plataforma</h3>
        <div className="chips">
          <span className="chip ok">{p.stats?.done || 0} concluídos</span>
          <span className={'chip ' + (p.stats?.no_show ? 'urgent' : 'gray')}>{p.stats?.no_show || 0} faltas</span>
          <span className={'chip ' + (p.stats?.cancelled ? 'warn' : 'gray')}>{p.stats?.cancelled || 0} cancelamentos após confirmar</span>
          {isSpace && p.history?.done > 0 && <span className="chip">{p.history.done} com você</span>}
        </div>
        <CriteriaList rating={p.rating} />
      </div>
      <div className="stats">
        <div className="stat"><div className="l"><Icon name="money" size={15} /> Mínimo</div><div className="v">{brl(p.min_rate)}</div></div>
        <div className="stat"><div className="l"><Icon name="pin" size={15} /> Distância</div><div className="v">{p.distance_km != null ? `≈ ${km(p.distance_km)}` : '—'} <small>atende até {p.radius_km} km</small></div></div>
      </div>
      <div className="card stack">
        <h3>Currículo</h3>
        <dl className="kv">
          <dt>Formação</dt><dd>{p.education || '—'}</dd>
          <dt>Experiência</dt><dd>{p.experience || '—'}</dd>
          <dt>Procedimentos</dt><dd>{p.procedures || '—'}</dd>
          <dt>Dias</dt><dd>{p.available_days.join(', ') || '—'}</dd>
          <dt>Turnos</dt><dd>{p.available_shifts.join(', ') || '—'}</dd>
          {p.phone && <><dt>Telefone</dt><dd>{p.phone}</dd></>}
          {p.email && <><dt>E-mail</dt><dd>{p.email}</dd></>}
        </dl>
        {!p.phone && <p className="small muted row" style={{ gap: 6 }}><Icon name="shield" size={15} /> Contatos e documentos liberados depois do match. A localização exata nunca é exibida.</p>}
      </div>
      {p.documents && (
        <div className="card stack">
          <h3 style={{ margin: 0 }}>Documentos</h3>
          {p.documents.length === 0 ? <p className="small muted" style={{ margin: 0 }}>Este profissional ainda não enviou documentos.</p> : <DocList items={p.documents} toast={toast} />}
        </div>
      )}
    </div>
  );
}
