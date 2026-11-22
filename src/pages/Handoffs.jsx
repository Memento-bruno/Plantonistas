import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, brl, dateBR, km } from '../api.js';
import { useApp } from '../App.jsx';
import { Empty, KindTile } from '../components.jsx';
import Icon from '../icons.jsx';

// Plantões que colegas querem repassar e que cabem no perfil e na agenda de quem está vendo.
export default function Handoffs() {
  const { toast } = useApp();
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const load = () => api('/handoffs').then((r) => setItems(r.items)).catch(() => setItems([]));
  useEffect(() => { load(); }, []);
  const accept = async (h) => {
    try {
      await api(`/handoffs/${h.id}/accept`, { method: 'POST' });
      toast('Você se ofereceu para cobrir. Falta a aprovação do espaço.');
      load();
    } catch (e) {
      toast(e.message);
    }
  };
  return (
    <div className="stack">
      <button className="btn-sm" onClick={() => navigate(-1)}><Icon name="back" size={16} /> Voltar</button>
      <h1 className="display" style={{ marginBottom: 0 }}>Repasses de <b>colegas</b></h1>
      <p className="small muted">Plantões já confirmados que um colega precisa passar adiante. O valor é o mesmo combinado com ele e o espaço aprova a troca.</p>
      {items && items.length === 0 && <Empty icon="users" title="Nenhum repasse aberto"><p className="small">Quando um colega da sua profissão pedir cobertura perto de você, o plantão aparece aqui.</p></Empty>}
      <div className="rows">
        {(items || []).map((h) => (
          <div key={h.id} className="card stack" style={{ gap: 10 }}>
            <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
              <KindTile kind="plantao" />
              <div className="grow">
                <div className="title">{h.listing.title}</div>
                <div className="small" style={{ fontWeight: 600 }}>{dateBR(h.listing.date)} · {h.listing.start_time}–{h.listing.end_time}</div>
                <div className="small muted">{h.listing.space.name} · {km(h.listing.distance_km)}</div>
              </div>
              <strong style={{ color: 'var(--brand-deep)' }}>{brl(h.listing.pro_receives)}</strong>
            </div>
            <p className="small muted" style={{ margin: 0 }}>Repassado por {h.from}{h.note ? `: “${h.note}”` : '.'}</p>
            <button className="btn-dark btn-block" onClick={() => accept(h)}><Icon name="check" size={18} /> Quero cobrir</button>
          </div>
        ))}
      </div>
    </div>
  );
}
