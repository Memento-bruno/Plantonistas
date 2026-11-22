import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { ListingCardContent } from '../components.jsx';
import Logo from '../Logo.jsx';

// Página pública de uma vaga, para o link compartilhado no WhatsApp.
export default function PublicListing() {
  const { id } = useParams();
  const { me, meta } = useApp();
  const [l, setL] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api(`/public/listings/${id}`).then(setL).catch((e) => setError(e.message)); }, [id]);

  const open = l?.status === 'aberta';
  return (
    <div className="stack" style={{ maxWidth: 520, margin: '0 auto', width: '100%' }}>
      {!me && <div className="brandmark" style={{ marginTop: 8 }}><Logo size={28} /><span>Plantonistas</span></div>}
      {error && <div className="error">{error}</div>}
      {!l && !error && <div className="empty">Carregando…</div>}
      {l && (
        <>
          {!open && <div className="notice">Esta {l.kind === 'plantao' ? 'vaga' : 'sala'} não está mais disponível.</div>}
          <div className="swipe-card" style={{ position: 'relative', boxShadow: 'none' }}>
            <ListingCardContent l={l} feePct={meta?.fee_pct ?? l.fee_pct} />
          </div>
          {me?.user.role === 'pro' && open && <Link to={`/explorar?tipo=${l.kind}&dia=${l.date}`} className="btn btn-primary btn-block btn-lg">Ver no Explorar</Link>}
          {me && me.user.role !== 'pro' && <Link to="/inicio" className="btn btn-block">Ir para o início</Link>}
          {!me && (
            <div className="stack" style={{ gap: 8 }}>
              <Link to="/cadastro" className="btn btn-primary btn-block btn-lg">Criar conta para me candidatar</Link>
              <Link to="/entrar" className="btn btn-block">Já tenho conta</Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
