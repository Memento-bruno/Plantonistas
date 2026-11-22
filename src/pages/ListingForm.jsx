import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { PROFESSIONS, SHIFT_TYPES, SECTORS, REQUIREMENTS, PAY_TERMS, PAY_METHODS, PRICE_UNITS } from '../shared/catalog.js';
import { PriceBox, DateStrip, ChipSelect } from '../components.jsx';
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
  return { kind: 'plantao', title: 'Cobertura urgente', profession: 'medico', specialty: '', date: localISO(d).slice(0, 10), start_time: localISO(d).slice(11, 16), end_time: end, patients: '', price: '', urgent: true, description: '', details: {}, room_id: '' };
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
  const [f, setF] = useState(urgentNow ? coverNow() : { kind: defaultKind, title: '', profession: defaultKind === 'sala' ? '' : 'medico', specialty: '', date: tomorrow(), start_time: '07:00', end_time: '19:00', patients: '', price: '', urgent: false, description: '', details: {}, room_id: '' });
  const [dates, setDates] = useState([]); // datas extras, além de f.date
  const [weeks, setWeeks] = useState(0);
  const [rooms, setRooms] = useState([]);
  const copyId = !id && params.get('copiar');
  const units = me.profile?.policy?.units || [];
  const setD = (k, v) => setF((s) => ({ ...s, details: { ...s.details, [k]: v } }));
  const [custom, setCustom] = useState(urgentNow);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  useEffect(() => {
    api('/my/rooms').then((r) => {
      setRooms(r.items);
      const pre = !id && r.items.find((x) => String(x.id) === params.get('sala'));
      if (pre) setF((s) => ({ ...s, kind: 'sala', urgent: false, profession: '', start_time: '08:00', end_time: '12:00', room_id: pre.id, title: pre.name, price: pre.price || '', details: { ...s.details, price_unit: pre.price_unit, instant: pre.instant } }));
    }).catch(() => {});
    const src = id || copyId;
    if (!src) return;
    api(`/listings/${src}`).then((l) => setF((cur) => ({ ...l, profession: l.profession || '', specialty: l.specialty || '', patients: l.patients || '', description: l.description || '', details: l.details || {}, room_id: l.room_id || '', ...(copyId ? { date: cur.date, urgent: false } : {}) })));
  }, [id, copyId]);

  // Datas escolhidas + repetição semanal.
  const allDates = (() => {
    const base = [...new Set([f.date, ...dates])];
    const out = new Set(base);
    for (const d of base) for (let w = 1; w <= weeks; w++) { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + 7 * w); out.add(localISO(x).slice(0, 10)); }
    return [...out].sort();
  })();
  const toggleDate = (d) => {
    if (id) return setF({ ...f, date: d });
    const sel = [...new Set([f.date, ...dates])];
    const next = sel.includes(d) ? sel.filter((x) => x !== d) : [...sel, d].sort();
    if (!next.length) return;
    setF({ ...f, date: next[0] });
    setDates(next.slice(1));
  };
  const pickRoom = (rid) => {
    const r = rooms.find((x) => String(x.id) === String(rid));
    setF((s) => ({ ...s, room_id: rid, ...(r ? { title: s.title || r.name, price: s.price || r.price || '', details: { ...s.details, price_unit: r.price_unit, instant: r.instant } } : {}) }));
  };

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
        const r = await api('/listings', { method: 'POST', body: { ...f, dates: allDates } });
        const avis = r.notified ? ` ${r.notified} ${r.notified === 1 ? 'profissional avisado' : 'profissionais avisados'}.` : '';
        toast(r.ids.length > 1 ? `${r.ids.length} datas publicadas.${avis}` : (isPlantao ? 'Plantão publicado!' : 'Sala publicada!') + avis);
        navigate(r.ids.length > 1 ? '/vagas' : `/vagas/${r.id}`);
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

      {!isPlantao && (
        <div className="card stack">
          <h3 style={{ margin: 0 }}>Sala</h3>
          {rooms.length > 0 ? (
            <label className="field">Qual sala você está oferecendo?
              <select value={f.room_id || ''} onChange={(e) => pickRoom(e.target.value)}>
                <option value="">Sem sala cadastrada</option>
                {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}{r.area_m2 ? ` (${r.area_m2} m²)` : ''}</option>)}
              </select>
            </label>
          ) : <p className="small muted" style={{ margin: 0 }}>Cadastre suas salas (fotos, metragem, equipamentos e regras) em <Link to="/salas">Cadastro de salas</Link> para não repetir tudo a cada publicação.</p>}
          <label className="row" style={{ cursor: 'pointer', alignItems: 'flex-start', gap: 12 }}>
            <input type="checkbox" checked={!!f.details.instant} onChange={(e) => setD('instant', e.target.checked)} />
            <span><strong>Reserva instantânea</strong><span className="small muted" style={{ display: 'block' }}>Profissional com registro verificado reserva na hora, sem esperar sua aprovação.</span></span>
          </label>
          <label className="field">Intervalo de limpeza entre turnos (min)<input type="number" min="0" step="5" value={f.details.cleaning_min || ''} onChange={(e) => setD('cleaning_min', e.target.value ? Number(e.target.value) : '')} placeholder="Ex.: 30" /></label>
        </div>
      )}

      {isPlantao && (
        <div className="card stack">
          <h3 style={{ margin: 0 }}>Ficha do plantão</h3>
          <p className="small muted" style={{ margin: 0 }}>Quanto mais completa, menos perguntas no chat.</p>
          <div className="grid2">
            <label className="field">Tipo<select value={f.details.shift_type || ''} onChange={(e) => setD('shift_type', e.target.value)}><option value="">Não informar</option>{SHIFT_TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field">Setor<select value={f.details.sector || ''} onChange={(e) => setD('sector', e.target.value)}><option value="">Não informar</option>{SECTORS.map((x) => <option key={x}>{x}</option>)}</select></label>
          </div>
          <label className="field">Equipe e retaguarda<input value={f.details.team || ''} onChange={(e) => setD('team', e.target.value)} placeholder="Ex.: 2 médicos, enfermagem e retaguarda de UTI" /></label>
          <div className="row wrap" style={{ gap: 14 }}>
            {[['rest', 'Sala de descanso'], ['meal', 'Alimentação'], ['parking', 'Estacionamento']].map(([k, t]) => (
              <label key={k} className="row small" style={{ cursor: 'pointer', gap: 8 }}><input type="checkbox" checked={!!f.details[k]} onChange={(e) => setD(k, e.target.checked)} /> {t}</label>
            ))}
          </div>
          <div><div className="small muted" style={{ marginBottom: 6 }}>Exigências</div><ChipSelect options={REQUIREMENTS} value={f.details.requirements || []} onChange={(v) => setD('requirements', v)} /></div>
          <div className="grid2">
            <label className="field">Forma de pagamento<select value={f.details.pay_method || ''} onChange={(e) => setD('pay_method', e.target.value)}><option value="">Não informar</option>{PAY_METHODS.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field">Prazo de pagamento<select value={f.details.pay_term || ''} onChange={(e) => setD('pay_term', e.target.value)}><option value="">Não informar</option>{PAY_TERMS.map((x) => <option key={x}>{x}</option>)}</select></label>
          </div>
        </div>
      )}

      <div className="card stack">
        <div className="row between"><h3 style={{ margin: 0 }}>Data</h3><span className="small muted">{new Date(f.date + 'T12:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</span></div>
        <DateStrip value={id ? f.date : [f.date, ...dates]} onChange={toggleDate} days={urgentNow ? 3 : 35} />
        {!id && !urgentNow && (
          <>
            <p className="small muted" style={{ margin: 0 }}>Toque em várias datas para publicar todas de uma vez.</p>
            <label className="field">Repetir toda semana
              <select value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
                <option value={0}>Não repetir</option>
                <option value={3}>Por mais 3 semanas (1 mês)</option>
                <option value={7}>Por mais 7 semanas (2 meses)</option>
                <option value={11}>Por mais 11 semanas (3 meses)</option>
              </select>
            </label>
            {allDates.length > 1 && <div className="notice small">{allDates.length} datas: {allDates.slice(0, 8).map((d) => d.split('-').reverse().slice(0, 2).join('/')).join(', ')}{allDates.length > 8 ? '…' : ''}</div>}
          </>
        )}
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
        {!isPlantao && (
          <label className="field">Cobrança
            <select value={f.details.price_unit || 'turno'} onChange={(e) => setD('price_unit', e.target.value)}>{PRICE_UNITS.map(([v, t]) => <option key={v} value={v}>Preço {t}</option>)}</select>
          </label>
        )}
        <label className="field">{isPlantao ? 'Valor que você paga pelo plantão (R$)' : 'Preço (R$)'}
          <input type="number" inputMode="decimal" min="0" step="any" value={f.price} onChange={set('price')} required />
        </label>
        {Number(f.price) > 0 && <PriceBox kind={f.kind} price={Number(f.price)} feePct={me.fee_pct} perspective="space" />}
        {units.length > 0 && (
          <label className="field">Unidade
            <select value={f.details.unit || ''} onChange={(e) => setD('unit', e.target.value)}><option value="">Não informar</option>{units.map((x) => <option key={x}>{x}</option>)}</select>
          </label>
        )}
        {isPlantao && !f.urgent && (
          <label className="row" style={{ cursor: 'pointer', alignItems: 'flex-start', gap: 12 }}>
            <input type="checkbox" checked={!!f.details.team_first} onChange={(e) => setD('team_first', e.target.checked)} style={{ marginTop: 3 }} />
            <span><strong className="row" style={{ gap: 4 }}><Icon name="star" size={16} /> Oferecer primeiro à equipe fixa</strong><span className="small muted">Nas primeiras 2 horas só os seus profissionais favoritos veem a vaga. Depois ela abre para todos.</span></span>
          </label>
        )}
        {isPlantao && (
          <label className="row" style={{ cursor: 'pointer', alignItems: 'flex-start', gap: 12 }}>
            <input type="checkbox" checked={!!f.urgent} onChange={set('urgent')} style={{ marginTop: 3 }} />
            <span><strong className="row" style={{ gap: 4 }}><Icon name="bolt" size={16} /> Urgente</strong><span className="small muted">Dispara para todos os profissionais compatíveis no raio. O primeiro que aceitar leva, sem precisar de match.</span></span>
          </label>
        )}
        <label className="field">Detalhes<textarea value={f.description} onChange={set('description')} placeholder="Estrutura, prontuário, acesso, uniforme…" /></label>
      </div>
      <button className="btn-dark btn-block btn-lg" disabled={busy}>{id ? 'Salvar' : allDates.length > 1 ? `Publicar ${allDates.length} datas` : 'Publicar'} <Icon name="chevron" size={18} /></button>
    </form>
  );
}
