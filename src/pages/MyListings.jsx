import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, brl, dateBR } from '../api.js';
import { professionLabel } from '../shared/catalog.js';

const STATUS = { aberta: ['Aberta', 'ok'], preenchida: ['Preenchida', 'gray'], cancelada: ['Cancelada', 'gray'] };

export default function MyListings() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api('/my/listings').then((r) => setItems(r.items)).catch((e) => setError(e.message)); }, []);

  return (
    <div className="stack">
      <div className="row between">
        <h1 style={{ margin: 0 }}>Minhas vagas</h1>
        <Link to="/vagas/nova" className="btn btn-primary btn-sm">+ Publicar</Link>
      </div>
      {error && <div className="error">{error}</div>}
      {items && items.length === 0 && (
        <div className="empty card">
          <div className="big">📋</div>
          <p>Você ainda não publicou nada.</p>
          <Link to="/vagas/nova" className="btn btn-primary">Publicar plantão ou sala</Link>
        </div>
      )}
      {items && items.length > 0 && (
        <div className="card" style={{ padding: 0 }}>
          {items.map((l) => (
            <Link key={l.id} to={`/vagas/${l.id}`} className="list-item">
              <div style={{ fontSize: '1.6rem' }}>{l.kind === 'plantao' ? '🩺' : '🚪'}</div>
              <div className="grow">
                <div className="row wrap" style={{ gap: 4 }}>
                  <strong>{l.title}</strong>
                  {l.urgent && <span className="chip urgent">⚡ Urgente</span>}
                  <span className={'chip ' + STATUS[l.status][1]}>{STATUS[l.status][0]}</span>
                </div>
                <div className="small muted">{dateBR(l.date)} · {l.start_time}–{l.end_time} · {l.kind === 'plantao' ? professionLabel(l.profession) : l.profession ? professionLabel(l.profession) : 'Qualquer profissão'}</div>
                <div className="small">
                  {l.interested > 0 && <span className="chip ok" style={{ marginRight: 6 }}>💚 {l.interested} interessado(s)</span>}
                  {l.matches > 0 && <span className="chip">🤝 {l.matches} match(es)</span>}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <strong>{brl(l.price)}</strong>
                <div className="small muted">{l.kind === 'plantao' ? 'você paga' : 'por turno'}</div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
