import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, brl, dateBR } from '../api.js';
import { useApp } from '../App.jsx';
import { Avatar } from '../components.jsx';

export const MATCH_STATUS = {
  match: ['Match: aguardando confirmação', 'warn'],
  confirmado: ['Confirmado', 'ok'],
  concluido: ['Concluído', 'gray'],
  cancelado: ['Cancelado', 'gray'],
};

export default function Matches() {
  const { me } = useApp();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api('/matches').then((r) => setItems(r.items)).catch((e) => setError(e.message)); }, []);
  const isPro = me.user.role === 'pro';

  return (
    <div className="stack">
      <h1>Matches</h1>
      <p className="small muted">Quando os dois lados têm interesse, o chat e os contatos são liberados aqui.</p>
      {error && <div className="error">{error}</div>}
      {items && items.length === 0 && (
        <div className="empty card"><div className="big">💬</div><p>Nenhum match ainda.</p><p className="small">{isPro ? 'Curta vagas no feed para começar.' : 'Curta profissionais nas suas vagas para começar.'}</p></div>
      )}
      {items && items.length > 0 && (
        <div className="card" style={{ padding: 0 }}>
          {items.map((m) => {
            const other = isPro ? m.space : m.pro;
            const [label, cls] = MATCH_STATUS[m.status];
            return (
              <Link key={m.id} to={`/matches/${m.id}`} className="list-item">
                <Avatar name={other.name} space={isPro} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <strong>{other.name}</strong>
                  <div className="small muted">{m.listing.title} · {dateBR(m.listing.date)}</div>
                  {m.last_message && <div className="small muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>💬 {m.last_message.body}</div>}
                  <span className={'chip ' + cls}>{label}</span>
                </div>
                <strong className="small">{brl(m.price.agreed)}</strong>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
