import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, brl, km } from '../api.js';
import { professionLabel } from '../shared/catalog.js';
import { Avatar, RatingChip } from '../components.jsx';

export default function ProView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api(`/pros/${id}`).then(setP).catch((e) => setError(e.message)); }, [id]);
  if (error) return <div className="error">{error}</div>;
  if (!p) return <div className="empty">Carregando…</div>;
  return (
    <div className="stack">
      <a href="#" className="small" onClick={(e) => { e.preventDefault(); navigate(-1); }}>← Voltar</a>
      <div className="card stack">
        <div className="row">
          <Avatar name={p.name} lg />
          <div>
            <h1 style={{ margin: 0 }}>{p.name}</h1>
            <div className="muted">{professionLabel(p.profession)} · {p.council} {p.reg_number}/{p.reg_uf}</div>
            <div className="row" style={{ marginTop: 6 }}>
              <RatingChip rating={p.rating} />
              {p.verified ? <span className="chip ok">✔ Registro verificado</span> : <span className="chip warn">Registro em análise</span>}
            </div>
          </div>
        </div>
        <div className="chips">{p.specialties.map((s) => <span key={s} className="chip">{s}</span>)}</div>
        {p.bio && <p>{p.bio}</p>}
      </div>
      <div className="card stack">
        <h3>Currículo</h3>
        <dl className="kv">
          <dt>Formação</dt><dd>{p.education || '—'}</dd>
          <dt>Experiência</dt><dd>{p.experience || '—'}</dd>
          <dt>Procedimentos</dt><dd>{p.procedures || '—'}</dd>
          <dt>Disponibilidade</dt><dd>{p.available_days.join(', ') || '—'} · {p.available_shifts.join(', ') || '—'}</dd>
          <dt>Mínimo por plantão</dt><dd>{brl(p.min_rate)}</dd>
          <dt>Atende até</dt><dd>{p.radius_km} km{p.distance_km != null ? ` (está a ${km(p.distance_km)})` : ''}</dd>
          {p.phone && <><dt>Telefone</dt><dd>{p.phone}</dd></>}
          {p.email && <><dt>E-mail</dt><dd>{p.email}</dd></>}
        </dl>
        {!p.phone && <p className="small muted">Contatos liberados depois do match.</p>}
      </div>
    </div>
  );
}
