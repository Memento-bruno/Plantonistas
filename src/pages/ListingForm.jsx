import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { PROFESSIONS } from '../shared/catalog.js';
import { PriceBox } from '../components.jsx';

const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); };

export default function ListingForm() {
  const { me, toast } = useApp();
  const { id } = useParams();
  const navigate = useNavigate();
  const defaultKind = me.profile?.space_type === 'sala_avulsa' ? 'sala' : 'plantao';
  const [f, setF] = useState({ kind: defaultKind, title: '', profession: 'medico', specialty: '', date: tomorrow(), start_time: '07:00', end_time: '19:00', patients: '', price: '', urgent: false, description: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  useEffect(() => {
    if (!id) return;
    api(`/listings/${id}`).then((l) => setF({ ...l, profession: l.profession || '', specialty: l.specialty || '', patients: l.patients || '', description: l.description || '' }));
  }, [id]);

  const prof = PROFESSIONS.find((p) => p.id === f.profession);
  const isPlantao = f.kind === 'plantao';

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (id) {
        await api(`/listings/${id}`, { method: 'PUT', body: f });
        toast('Vaga atualizada.');
        navigate(`/vagas/${id}`);
      } else {
        const r = await api('/listings', { method: 'POST', body: f });
        toast(isPlantao ? 'Plantão publicado! Veja os profissionais próximos.' : 'Sala publicada!');
        navigate(`/vagas/${r.id}`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="stack" onSubmit={submit}>
      <h1>{id ? 'Editar vaga' : 'Publicar'}</h1>
      {!id && (
        <div className="tabs">
          <button type="button" className={isPlantao ? 'on' : ''} onClick={() => setF({ ...f, kind: 'plantao', profession: f.profession || 'medico' })}>🩺 Plantão</button>
          <button type="button" className={!isPlantao ? 'on' : ''} onClick={() => setF({ ...f, kind: 'sala', urgent: false })}>🚪 Sala para aluguel</button>
        </div>
      )}
      <p className="small muted">{isPlantao ? 'Você paga o profissional para atender seus pacientes neste dia.' : 'O profissional paga você para usar a sala e atender os pacientes dele.'}</p>
      {error && <div className="error">{error}</div>}
      <div className="card stack">
        <label className="field">Título<input value={f.title} onChange={set('title')} placeholder={isPlantao ? 'Ex.: Plantão 12h clínica geral' : 'Ex.: Sala 2 com maca (manhã)'} required /></label>
        <div className="grid2">
          <label className="field">Profissão
            <select value={f.profession} onChange={(e) => setF({ ...f, profession: e.target.value, specialty: '' })}>
              {!isPlantao && <option value="">Qualquer profissão</option>}
              {PROFESSIONS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          {isPlantao && (
            <label className="field">Especialidade
              <select value={f.specialty} onChange={set('specialty')}>
                <option value="">Qualquer</option>
                {(prof?.specialties || []).map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          )}
        </div>
        <label className="field">Data<input type="date" value={f.date} onChange={set('date')} required /></label>
        <div className="grid2">
          <label className="field">Início<input type="time" value={f.start_time} onChange={set('start_time')} required /></label>
          <label className="field">Fim<input type="time" value={f.end_time} onChange={set('end_time')} required /></label>
        </div>
        {isPlantao && <label className="field">Pacientes agendados<input type="number" min="0" value={f.patients} onChange={set('patients')} /></label>}
        <label className="field">{isPlantao ? 'Valor que você paga pelo plantão (R$)' : 'Preço do turno (R$)'}
          <input type="number" min="1" step="10" value={f.price} onChange={set('price')} required />
        </label>
        {Number(f.price) > 0 && <PriceBox kind={f.kind} price={Number(f.price)} feePct={me.fee_pct} perspective="space" />}
        {isPlantao && (
          <label className="row" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={!!f.urgent} onChange={set('urgent')} style={{ width: 'auto' }} />
            <span><strong>⚡ Urgente</strong><br /><span className="small muted">Dispara para todos os profissionais compatíveis no raio. O primeiro que aceitar leva, sem precisar de match.</span></span>
          </label>
        )}
        <label className="field">Detalhes<textarea value={f.description} onChange={set('description')} placeholder="Estrutura, prontuário, acesso, uniforme…" /></label>
      </div>
      <button className="btn-primary btn-block" disabled={busy}>{id ? 'Salvar' : 'Publicar'}</button>
    </form>
  );
}
