import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Empty } from '../components.jsx';
import { ListingRow } from './Home.jsx';
import Icon from '../icons.jsx';

const GROUPS = [['aberta', 'Abertas'], ['preenchida', 'Preenchidas'], ['cancelada', 'Canceladas']];

export default function MyListings() {
  const [items, setItems] = useState(null);
  const [tab, setTab] = useState('aberta');
  const [error, setError] = useState(null);
  useEffect(() => { api('/my/listings').then((r) => setItems(r.items)).catch((e) => setError(e.message)); }, []);
  const shown = (items || []).filter((l) => l.status === tab);

  return (
    <div className="stack">
      <div className="row between">
        <h1 className="display" style={{ margin: 0 }}>Minhas <b>vagas</b></h1>
        <Link to="/vagas/nova" className="btn btn-dark btn-sm"><Icon name="plus" size={16} /> Publicar</Link>
      </div>
      <div className="pills">
        {GROUPS.map(([id, label]) => (
          <button key={id} className={'pill' + (tab === id ? ' on' : '')} onClick={() => setTab(id)}>
            {label} {items ? `(${items.filter((l) => l.status === id).length})` : ''}
          </button>
        ))}
      </div>
      {error && <div className="error">{error}</div>}
      {items && shown.length === 0 && (
        <Empty icon="file" title="Nada por aqui">
          {tab === 'aberta' && <Link to="/vagas/nova" className="btn btn-primary" style={{ marginTop: 8 }}>Publicar plantão ou sala</Link>}
        </Empty>
      )}
      <div className="rows">
        {shown.map((l) => (
          <ListingRow
            key={l.id}
            l={l}
            to={`/vagas/${l.id}`}
            right={
              <span className="row" style={{ gap: 6 }}>
                {l.interested > 0 && <span className="chip ok"><Icon name="heart" size={12} /> {l.interested}</span>}
                {l.matches > 0 && <span className="chip"><Icon name="chat" size={12} /> {l.matches}</span>}
              </span>
            }
          />
        ))}
      </div>
    </div>
  );
}
