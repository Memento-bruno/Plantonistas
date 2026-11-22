import React, { useEffect, useState } from 'react';
import { api, brl, dateBR } from '../api.js';
import { useApp } from '../App.jsx';
import { professionLabel, spaceTypeLabel, COUNCIL_LOOKUP } from '../shared/catalog.js';
import { useGeolocation, KindTile } from '../components.jsx';
import Icon from '../icons.jsx';

export default function Admin() {
  const { toast, refreshMe, logout } = useApp();
  const [d, setD] = useState(null);
  const [fee, setFee] = useState('');
  const [tab, setTab] = useState('users');
  const [confirmReset, setConfirmReset] = useState(false);
  const geo = useGeolocation();
  const load = () => api('/admin/overview').then((r) => { setD(r); setFee(String(r.fee_pct)); });
  useEffect(() => { load(); }, []);

  const saveFee = async () => {
    try {
      await api('/admin/settings', { method: 'PUT', body: { fee_pct: Number(fee) } });
      toast(`Taxa atualizada para ${fee}%.`);
      load();
      refreshMe();
    } catch (e) { toast(e.message); }
  };
  const verify = async (u, v) => { await api(`/admin/users/${u.id}/verify`, { method: 'POST', body: { verified: v } }); load(); };
  const recenter = async () => {
    const pos = await geo.locate();
    if (!pos) return;
    await api('/demo/recenter', { method: 'POST', body: { ...pos, label: 'Perto de você' } });
    toast('Dados de demonstração movidos para perto de você.');
    load();
  };
  const reset = async () => {
    if (!confirmReset) return setConfirmReset(true);
    await api('/admin/reset', { method: 'POST' });
    toast('Dados de demonstração recriados. Entre de novo.');
    logout();
  };

  if (!d) return <div className="empty">Carregando…</div>;
  const s = d.stats;
  return (
    <div className="stack">
      <h1 className="display" style={{ marginBottom: 0 }}>Painel da <b>equipe</b></h1>
      <div className="stats">
        <div className="stat"><div className="l"><Icon name="users" size={15} /> Profissionais</div><div className="v">{s.pros}</div></div>
        <div className="stat"><div className="l"><Icon name="building" size={15} /> Espaços</div><div className="v">{s.spaces}</div></div>
        <div className="stat"><div className="l"><Icon name="file" size={15} /> Vagas abertas</div><div className="v">{s.open_listings}</div></div>
        <div className="stat"><div className="l"><Icon name="heart" size={15} /> Matches</div><div className="v">{s.matches} <small>{s.confirmed} confirmados</small></div></div>
        <div className="stat"><div className="l"><Icon name="money" size={15} /> Volume confirmado</div><div className="v">{brl(s.gmv)}</div></div>
        <div className="stat"><div className="l"><Icon name="star" size={15} /> Receita da plataforma</div><div className="v" style={{ color: 'var(--brand-deep)' }}>{brl(s.revenue)}</div></div>
      </div>

      <div className="card stack">
        <h3>Taxa da plataforma</h3>
        <p className="small muted">Percentual sobre o valor pago pela clínica (plantão) ou recebido pelo locador (sala). Vale para novos matches.</p>
        <div className="row">
          <input type="number" min="0" max="50" step="0.5" value={fee} onChange={(e) => setFee(e.target.value)} style={{ maxWidth: 120 }} />
          <span>%</span>
          <button className="btn-dark" onClick={saveFee}>Salvar</button>
        </div>
      </div>

      <div className="tabs">
        <button className={tab === 'users' ? 'on' : ''} onClick={() => setTab('users')}>Cadastros {s.pending ? `(${s.pending} pendentes)` : ''}</button>
        <button className={tab === 'listings' ? 'on' : ''} onClick={() => setTab('listings')}>Vagas</button>
      </div>

      {tab === 'users' && (
        <div className="card scroll-x" style={{ padding: 8 }}>
          <table className="t">
            <thead><tr><th>Nome</th><th>Tipo / registro</th><th>Status</th></tr></thead>
            <tbody>
              {d.users.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.name}</strong><div className="small muted">{u.email}</div></td>
                  <td className="small">{u.role === 'pro' ? <>{professionLabel(u.profession)}<br />{u.council}-{u.reg_uf || '??'} {u.reg_number || '—'}{COUNCIL_LOOKUP[u.council] && <><br /><a href={COUNCIL_LOOKUP[u.council]} target="_blank" rel="noreferrer">Consultar no conselho</a></>}{u.docs > 0 && <><br />{u.docs} {u.docs === 1 ? 'documento enviado' : 'documentos enviados'}</>}</> : spaceTypeLabel(u.space_type)}</td>
                  <td>
                    {u.verified
                      ? <button className="btn-sm" onClick={() => verify(u, false)}><Icon name="check" size={14} /> Verificado</button>
                      : <button className="btn-sm btn-primary" onClick={() => verify(u, true)}>Aprovar</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted" style={{ padding: 8 }}>A checagem do registro é manual: abra a consulta do conselho, confira nome, número, UF e situação, e só então aprove. O selo mostra o conselho e a UF conferidos. A consulta automática depende de contrato com cada conselho.</p>
        </div>
      )}

      {tab === 'listings' && (
        <div className="card scroll-x" style={{ padding: 8 }}>
          <table className="t">
            <thead><tr><th>Vaga</th><th>Data</th><th>Valor</th><th>Status</th></tr></thead>
            <tbody>
              {d.listings.map((l) => (
                <tr key={l.id}>
                  <td><div className="row" style={{ gap: 8 }}><KindTile kind={l.kind} urgent={!!l.urgent} size={16} /><div>{l.title}<div className="small muted">{l.space_name}</div></div></div></td>
                  <td className="small">{dateBR(l.date)}</td>
                  <td className="small">{brl(l.price)}<div className="muted">líq. {brl(l.net)}</div></td>
                  <td className="small">{l.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card stack">
        <h3>Dados de demonstração</h3>
        <p className="small muted">Centro atual: {d.center.label} ({d.center.lat.toFixed(3)}, {d.center.lng.toFixed(3)})</p>
        {geo.error && <div className="error small">{geo.error}</div>}
        <button onClick={recenter} disabled={geo.loading}><Icon name="gps" size={18} /> Mover a demo para perto de mim</button>
        <button className="btn-danger" onClick={reset}>{confirmReset ? 'Toque de novo: apaga tudo e recria a demo' : 'Recriar dados de demonstração'}</button>
      </div>
    </div>
  );
}
