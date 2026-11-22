import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, brl, dateBR } from '../api.js';
import { useApp } from '../App.jsx';
import { Avatar, Empty } from '../components.jsx';
import Icon from '../icons.jsx';

export const MATCH_STATUS = {
  match: ['Aguardando confirmação', 'warn'],
  confirmado: ['Confirmado', 'ok'],
  concluido: ['Concluído', 'gray'],
  cancelado: ['Cancelado', 'gray'],
};

export default function Matches() {
  const { me } = useApp();
  const [items, setItems] = useState(null);
  const [tab, setTab] = useState('ativos');
  const [error, setError] = useState(null);
  useEffect(() => { api('/matches').then((r) => setItems(r.items)).catch((e) => setError(e.message)); }, []);
  const isPro = me.user.role === 'pro';
  const shown = (items || []).filter((m) => (tab === 'ativos' ? ['match', 'confirmado'].includes(m.status) : ['concluido', 'cancelado'].includes(m.status)));

  return (
    <div className="stack">
      <h1 className="display" style={{ marginBottom: 0 }}>Seus <b>matches</b></h1>
      <p className="small muted">Quando os dois lados têm interesse, o chat e os contatos são liberados aqui.</p>
      <div className="seg">
        <button className={tab === 'ativos' ? 'on' : ''} onClick={() => setTab('ativos')}>Ativos</button>
        <button className={tab === 'hist' ? 'on' : ''} onClick={() => setTab('hist')}>Histórico</button>
      </div>
      {error && <div className="error">{error}</div>}
      {items && shown.length === 0 && (
        <Empty icon="chat" title={tab === 'ativos' ? 'Nenhum match ativo' : 'Nada no histórico ainda'}>
          {tab === 'ativos' && <p className="small">{isPro ? 'Demonstre interesse em vagas para começar.' : 'Demonstre interesse em profissionais nas suas vagas.'}</p>}
        </Empty>
      )}
      <div className="rows">
        {shown.map((m) => {
          const other = isPro ? m.space : m.pro;
          const [label, cls] = MATCH_STATUS[m.status];
          return (
            <Link key={m.id} to={`/matches/${m.id}`} className="rowcard" style={{ alignItems: 'flex-start' }}>
              <Avatar name={other.name} space={isPro} />
              <div className="grow">
                <div className="row between"><span className="title">{other.name}</span><strong className="small">{brl(m.price.agreed)}</strong></div>
                <div className="small muted">{m.listing.title} · {dateBR(m.listing.date)}</div>
                {m.last_message && (
                  <div className="small muted row" style={{ gap: 5, marginTop: 2 }}>
                    <Icon name="chat" size={13} />
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.last_message.body}</span>
                  </div>
                )}
                <span className={'chip ' + cls} style={{ marginTop: 6 }}>{m.status === 'match' && m.listing.kind === 'sala' ? 'Pedido de reserva' : label}</span>
                {['pendente', 'atrasado'].includes(m.payment?.status) && <span className={'chip ' + (m.payment.status === 'atrasado' ? 'urgent' : 'warn')} style={{ marginTop: 6, marginLeft: 6 }}>{m.payment.status === 'atrasado' ? 'Pagamento atrasado' : 'Pagamento pendente'}</span>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
