import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, km } from '../api.js';
import { useApp } from '../App.jsx';
import { professionLabel } from '../shared/catalog.js';
import { Avatar, Empty, RatingChip, VerifiedChip } from '../components.jsx';
import Icon from '../icons.jsx';

// Equipe fixa (profissionais favoritos) e gestores (outros logins do mesmo espaço).
export default function Team() {
  const { toast, me } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [adding, setAdding] = useState(false);
  const load = () => api('/my/team').then(setData).catch(() => setData({ items: [], members: [] }));
  useEffect(() => { load(); }, []);
  const remove = async (p) => {
    await api(`/pros/${p.id}/favorite`, { method: 'POST', body: { favorite: false } }).catch((e) => toast(e.message));
    load();
  };
  const invite = async (e) => {
    e.preventDefault();
    try {
      await api('/my/members', { method: 'POST', body: f });
      toast('Gestor criado. Passe o e-mail e a senha provisória para a pessoa.');
      setF({ name: '', email: '', password: '' });
      setAdding(false);
      load();
    } catch (err) {
      toast(err.message);
    }
  };
  const dropMember = async (m) => {
    await api(`/my/members/${m.id}`, { method: 'DELETE' }).catch((e) => toast(e.message));
    load();
  };
  return (
    <div className="stack">
      <button className="btn-sm" onClick={() => navigate(-1)}><Icon name="back" size={16} /> Voltar</button>
      <h1 className="display" style={{ marginBottom: 0 }}>Sua <b>equipe fixa</b></h1>
      <p className="small muted">Profissionais que já trabalharam bem com você. Eles recebem suas vagas primeiro, mesmo fora do raio, e você pode publicar uma vaga só para eles nas 2 primeiras horas.</p>
      {data && data.items.length === 0 && <Empty icon="star" title="Ninguém na equipe fixa ainda"><p className="small">Abra o currículo de um profissional e toque em “Adicionar à equipe fixa”.</p></Empty>}
      <div className="rows">
        {(data?.items || []).map((p) => (
          <div key={p.id} className="rowcard" style={{ alignItems: 'flex-start' }}>
            <Avatar name={p.name} />
            <Link to={`/profissional/${p.id}`} className="grow" style={{ textDecoration: 'none', color: 'inherit', minWidth: 0 }}>
              <div className="title">{p.name}</div>
              <div className="small muted">{professionLabel(p.profession)}{p.specialties[0] ? ` · ${p.specialties[0]}` : ''} · ≈ {km(p.distance_km)}</div>
              <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                <RatingChip rating={p.rating} /><VerifiedChip verified={p.verified} />
                <span className="chip gray">{p.done_here} {p.done_here === 1 ? 'plantão' : 'plantões'} com você</span>
              </div>
            </Link>
            <button className="btn-sm btn-ghost" onClick={() => remove(p)} aria-label={`Remover ${p.name} da equipe fixa`}><Icon name="x" size={16} /></button>
          </div>
        ))}
      </div>

      <div className="card stack">
        <h3 style={{ margin: 0 }}>Gestores</h3>
        <p className="small muted" style={{ margin: 0 }}>Outras pessoas que publicam vagas e aprovam profissionais em nome de {me.user.name}, cada uma com o próprio login.</p>
        {(data?.members || []).map((m) => (
          <div key={m.id} className="row between">
            <div><div className="small" style={{ fontWeight: 600 }}>{m.name}</div><div className="tiny muted">{m.email}</div></div>
            {!me.user.member && <button className="btn-sm btn-ghost btn-danger" onClick={() => dropMember(m)}>Remover</button>}
          </div>
        ))}
        {data && data.members.length === 0 && <p className="small muted" style={{ margin: 0 }}>Nenhum gestor além de você.</p>}
        {!me.user.member && (adding ? (
          <form className="stack" onSubmit={invite}>
            <label className="field">Nome<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
            <label className="field">E-mail de acesso<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></label>
            <label className="field">Senha provisória<input type="text" minLength={6} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></label>
            <div className="row"><button type="button" className="grow" onClick={() => setAdding(false)}>Cancelar</button><button className="grow btn-dark">Criar gestor</button></div>
          </form>
        ) : <button className="btn-block" onClick={() => setAdding(true)}><Icon name="plus" size={18} /> Adicionar gestor</button>)}
      </div>
    </div>
  );
}
