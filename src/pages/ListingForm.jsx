import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { PROFESSIONS } from '../shared/catalog.js';
import { PriceBox, DateStrip } from '../components.jsx';
import Icon from '../icons.jsx';

const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const localISO = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString();
// "Cobrir falta agora": urgente, hoje, da próxima hora cheia até a troca de turno (07h ou 19h).
const coverNow = () => {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  const h = d.getHours();
  const end = h >= 7 && h < 19 ? '19:00' : '07:00';
  return { kind: 'plantao', title: 'Cobertura urgente', profession: 'medico', specialty: '', date: localISO(d).slice(0, 10), start_time: localISO(d).slice(11, 16), end_time: end, patients: '', price: '', urgent: true, description: '' };
};
const SLOTS = {
  plantao: [['Manhã', '07:00', '13:00'], ['Tarde', '13:00', '19:00'], ['12h dia', '07:00', '19:00'], ['12h noite', '19:00', '07:00'], ['24h', '07:00', '07:00']],
  sala: [['Manhã', '08:00', '12:00'], ['Tarde', '13:00', '18:00'], ['Noite', '18:00', '22:00'], ['Dia todo', '08:00', '18:00']],
};

export default function ListingForm() {
  const { me, toast } = useApp();
  const { id } = useParams();
  const navigate = useNavigate();
  const defaultKind = me.profile?.space_type === 'sala_avulsa' ? 'sala' : 'plantao';
  const [params] = useSearchParams();
  const urgentNow = !id && params.get('urgente') === '1';
  const [f, setF] = useState(urgentNow ? coverNow() : { kind: defaultKind, title: '', profession: defaultKind === 'sala' ? '' : 'medico', specialty: '', date: tomorrow(), start_time: '07:00', end_time: '19:00', patients: '', price: '', urgent: false, description: '' });
  const [custom, setCustom] = useState(urgentNow);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  useEffect(() => {
    if (!id) return;
    api(`/listings/${id}`).then((l) => setF({ ...l, profession: l.profession || '', specialty: l.specialty || '', patients: l.patients || '', description: l.description || '' }));
  }, [id]);

  const prof = PROFESSIONS.find((p) => p.id === f.profession);
  const isPlantao = f.kind === 'plantao';
  const slots = SLOTS[f.kind];
  const slotOn = (s) => !custom && f.start_time === s[1] && f.end_time === s[2];
  const anySlot = slots.some(slotOn);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (id) {
        await api(`/listings/${id}`, { method: 'PUT', body: f });
        toast(isPlantao ? 'Vaga atualizada.' : 'Horário atualizado.');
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
      <h1 className="display" style={{ marginBottom: 0 }}>{id ? <>Editar <b>{isPlantao ? 'vaga' : 'horário'}</b></> : urgentNow ? <>Cobrir falta <b>agora</b></> : <>Publicar <b>{isPlantao ? 'plantão' : 'sala'}</b></>}</h1>
      {!id && (
        <div className="seg">
          <button type="button" className={isPlantao ? 'on' : ''} onClick={() => setF({ ...f, kind: 'plantao', profession: f.profession || 'medico', start_time: '07:00', end_time: '19:00' })}><Icon name="steth" size={16} /> Plantão</button>
          <button type="button" className={!isPlantao ? 'on' : ''} onClick={() => setF({ ...f, kind: 'sala', urgent: false, start_time: '08:00', end_time: '12:00' })}><Icon name="door" size={16} /> Sala para aluguel</button>
        </div>
      )}
      <p className="small muted">{isPlantao ? 'Você paga o profissional para atender seus pacientes neste dia.' : 'O profissional paga você para usar a sala e atender os pacientes dele.'}</p>
      {error && <div className="error">{error}</div>}

      <div className="card stack">
        <label className="field">Título<input value={f.title} onChange={set('title')} placeholder={isPlantao ? 'Ex.: Plantão 12h clínica geral' : 'Ex.: Sala 2 com maca'} required /></label>
        <div className="grid2">
          <label className="field">Profissão
            <select value={f.profession} onChange={(e) => setF({ ...f, profession: e.target.value, specialty: '' })}>
              {!isPlantao && <option value="">Qualquer profissão</option>}
              {PROFESSIONS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          {isPlantao ? (
            <label className="field">Especialidade
              <select value={f.specialty} onChange={set('specialty')}>
                <option value="">Qualquer</option>
                {(prof?.specialties || []).map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          ) : <div />}
        </div>
      </div>

      <div className="card stack">
        <div className="row between"><h3 style={{ margin: 0 }}>Data</h3><span className="small muted">{new Date(f.date + 'T12:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</span></div>
        <DateStrip value={f.date} onChange={(d) => setF({ ...f, date: d })} days={urgentNow ? 3 : 21} />
        <h3 style={{ margin: '8px 0 0' }}>Horário</h3>
        <div className="slots">
          {slots.map((s) => (
            <button type="button" key={s[0]} className={'slot' + (slotOn(s) ? ' on' : '')} onClick={() => { setCustom(false); setF({ ...f, start_time: s[1], end_time: s[2] }); }}>
              {s[0]} <span style={{ opacity: 0.7 }}>{s[1]}–{s[2]}</span>
            </button>
          ))}
          <button type="button" className={'slot' + (custom || !anySlot ? ' on' : '')} onClick={() => setCustom(true)}>Outro horário</button>
        </div>
        {(custom || !anySlot) && (
          <div className="grid2">
            <label className="field">Início<input type="time" value={f.start_time} onChange={set('start_time')} required /></label>
            <label className="field">Fim<input type="time" value={f.end_time} onChange={set('end_time')} required /></label>
          </div>
        )}
      </div>

      <div className="card stack">
        {isPlantao && <label className="field">Pacientes agendados<input type="number" min="0" value={f.patients} onChange={set('patients')} /></label>}
        <label className="field">{isPlantao ? 'Valor que você paga pelo plantão (R$)' : 'Preço do turno (R$)'}
          <input type="number" inputMode="decimal" min="0" step="any" value={f.price} onChange={set('price')} required />
        </label>
        {Number(f.price) > 0 && <PriceBox kind={f.kind} price={Number(f.price)} feePct={me.fee_pct} perspective="space" />}
        {isPlantao && (
          <label className="row" style={{ cursor: 'pointer', alignItems: 'flex-start', gap: 12 }}>
            <input type="checkbox" checked={!!f.urgent} onChange={set('urgent')} style={{ marginTop: 3 }} />
            <span><strong className="row" style={{ gap: 4 }}><Icon name="bolt" size={16} /> Urgente</strong><span className="small muted">Dispara para todos os profissionais compatíveis no raio. O primeiro que aceitar leva, sem precisar de match.</span></span>
          </label>
        )}
        <label className="field">Detalhes<textarea value={f.description} onChange={set('description')} placeholder="Estrutura, prontuário, acesso, uniforme…" /></label>
      </div>
      <button className="btn-dark btn-block btn-lg" disabled={busy}>{id ? 'Salvar' : 'Publicar'} <Icon name="chevron" size={18} /></button>
    </form>
  );
}
