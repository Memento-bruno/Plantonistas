import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Empty } from '../components.jsx';
import Icon from '../icons.jsx';

const ICONS = { urgente: 'bolt', vaga_nova: 'search', match: 'heart', interesse: 'heart', confirmado: 'check', cancelado: 'x', preenchida: 'x', mensagem: 'chat', lembrete24h: 'clock', lembrete2h: 'clock', pago: 'money', repasse: 'money', verificado: 'shield', doc_vencendo: 'file', doc_vencido: 'file', nao_compareceu: 'x', checkin: 'pin', troca: 'users', favorito: 'star' };
const ago = (s) => {
  const min = Math.max(0, Math.round((Date.now() - new Date(s.replace(' ', 'T') + 'Z').getTime()) / 60000));
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.round(min / 60)} h`;
  return `há ${Math.round(min / 1440)} d`;
};

// Central de avisos: tudo o que aconteceu com as vagas, conversas e combinados da pessoa.
export default function Notifications() {
  const [items, setItems] = useState(null);
  useEffect(() => {
    api('/notifications').then((r) => {
      setItems(r.items);
      if (r.unread) api('/notifications/read', { method: 'POST' }).catch(() => {});
    }).catch(() => setItems([]));
  }, []);
  return (
    <div className="stack">
      <h1 className="display" style={{ marginBottom: 0 }}>Seus <b>avisos</b></h1>
      <p className="small muted" style={{ margin: 0 }}>Vagas novas no seu perfil, urgentes, conversas, confirmações e lembretes de 24 h e 2 h aparecem aqui.</p>
      {items && items.length === 0 && <Empty icon="bell" title="Nenhum aviso por enquanto"><p className="small">Quando algo acontecer com suas vagas ou conversas, você vê aqui.</p></Empty>}
      <div className="rows">
        {(items || []).map((n) => {
          const inner = (
            <>
              <div className={'tile' + (n.kind === 'urgente' ? ' urgent' : '')}><Icon name={ICONS[n.kind] || 'bell'} size={20} /></div>
              <div className="grow">
                <div className="title clamp2">{n.title}</div>
                {n.body && <div className="small muted clamp2">{n.body}</div>}
                <div className="tiny muted">{ago(n.created_at)}</div>
              </div>
              {!n.read_at && <span className="badge" aria-label="Novo">novo</span>}
            </>
          );
          return n.link ? <Link key={n.id} to={n.link} className="rowcard" style={{ alignItems: 'flex-start' }}>{inner}</Link> : <div key={n.id} className="rowcard" style={{ alignItems: 'flex-start', cursor: 'default' }}>{inner}</div>;
        })}
      </div>
    </div>
  );
}
