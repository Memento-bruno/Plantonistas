import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, brl } from '../api.js';
import { useApp } from '../App.jsx';
import { PROFESSIONS, STRUCTURE_ITEMS, PRICE_UNITS, priceUnitLabel, professionLabel } from '../shared/catalog.js';
import { ChipSelect, Empty, Modal, shrinkImage } from '../components.jsx';
import Icon from '../icons.jsx';

const EMPTY = { name: '', area_m2: '', equipment: [], professions: [], activities: '', rules: '', price: '', price_unit: 'turno', instant: false };
const EQUIPMENT = [...STRUCTURE_ITEMS.filter((x) => !['Recepção', 'Estacionamento', 'Acessibilidade'].includes(x)), 'Pia', 'Lavabo', 'Mesa e cadeiras', 'Poltronas', 'Isolamento acústico', 'Impressora'];

// Cadastro de salas: cada sala tem fotos, metragem, equipamentos, profissões aceitas e regras próprias.
export default function Rooms() {
  const { toast } = useApp();
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const load = () => api('/my/rooms').then((r) => setItems(r.items)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = edit.id ? await api(`/my/rooms/${edit.id}`, { method: 'PUT', body: edit }) : await api('/my/rooms', { method: 'POST', body: edit });
      setItems(r.items);
      // Sala nova fica aberta para receber as fotos.
      setEdit(edit.id ? null : r.items.find((x) => x.id === r.id));
      toast(edit.id ? 'Sala atualizada.' : 'Sala criada. Agora adicione as fotos.');
    } catch (err) {
      toast(err.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    const r = await api(`/my/rooms/${edit.id}`, { method: 'DELETE' });
    setItems(r.items);
    setEdit(null);
    toast('Sala removida.');
  };
  const addPhotos = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    setBusy(true);
    try {
      for (const file of files) await api('/me/photos', { method: 'POST', body: { data: await shrinkImage(file), room_id: edit.id } });
      const r = await api('/my/rooms');
      setItems(r.items);
      setEdit((cur) => ({ ...cur, photos: r.items.find((x) => x.id === cur.id)?.photos || [] }));
    } catch (err) {
      toast(err.message);
    } finally {
      setBusy(false);
    }
  };
  const removePhoto = async (pid) => {
    await api(`/me/photos/${pid}`, { method: 'DELETE' });
    setEdit((cur) => ({ ...cur, photos: cur.photos.filter((p) => p.id !== pid) }));
    load();
  };
  const set = (k) => (e) => setEdit({ ...edit, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  return (
    <div className="stack">
      <button className="btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => navigate('/vagas')}><Icon name="back" size={16} /> Voltar</button>
      <div className="row between">
        <h1 className="display" style={{ margin: 0 }}>Cadastro de <b>salas</b></h1>
        <button className="btn-dark btn-sm" onClick={() => setEdit({ ...EMPTY })}><Icon name="plus" size={16} /> Nova sala</button>
      </div>
      <p className="small muted" style={{ margin: 0 }}>Cadastre cada sala uma vez. Ao publicar um horário, é só escolher a sala.</p>
      {error && <div className="error">{error}</div>}
      {items && items.length === 0 && <Empty icon="door" title="Nenhuma sala cadastrada"><button className="btn-primary" onClick={() => setEdit({ ...EMPTY })}>Cadastrar a primeira sala</button></Empty>}
      <div className="rows">
        {(items || []).map((r) => (
          <div key={r.id} className="rowcard" onClick={() => setEdit(r)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setEdit(r); }}>
            {r.photos[0] ? <img className="thumb" src={r.photos[0].url} alt="" style={{ width: 56, height: 56, borderRadius: 14, objectFit: 'cover' }} /> : <div className="tile sala"><Icon name="door" /></div>}
            <div className="grow">
              <div className="title">{r.name}</div>
              <div className="small muted">{[r.area_m2 && `${r.area_m2} m²`, r.price && `${brl(r.price)} ${priceUnitLabel(r.price_unit)}`, `${r.photos.length} ${r.photos.length === 1 ? 'foto' : 'fotos'}`].filter(Boolean).join(' · ')}</div>
              <div className="small muted">{r.professions.length ? r.professions.map(professionLabel).join(', ') : 'Qualquer profissão'}</div>
            </div>
            <Link to={`/vagas/nova?sala=${r.id}`} className="btn btn-sm btn-primary" onClick={(e) => e.stopPropagation()}>Publicar</Link>
          </div>
        ))}
      </div>

      {edit && (
        <Modal onClose={() => setEdit(null)}>
          <form className="stack" onSubmit={save}>
            <h2 style={{ margin: 0 }}>{edit.id ? 'Editar sala' : 'Nova sala'}</h2>
            <label className="field">Nome<input value={edit.name} onChange={set('name')} placeholder="Ex.: Sala 2 com maca" required /></label>
            <div className="grid2">
              <label className="field">Metragem (m²)<input type="number" min="0" step="any" value={edit.area_m2 || ''} onChange={set('area_m2')} /></label>
              <label className="field">Preço-base (R$)<input type="number" min="0" step="any" value={edit.price || ''} onChange={set('price')} /></label>
            </div>
            <label className="field">Cobrança<select value={edit.price_unit} onChange={set('price_unit')}>{PRICE_UNITS.map(([v, t]) => <option key={v} value={v}>Preço {t}</option>)}</select></label>
            <div><div className="small muted" style={{ marginBottom: 6 }}>Equipamentos desta sala</div><ChipSelect options={EQUIPMENT} value={edit.equipment} onChange={(v) => setEdit({ ...edit, equipment: v })} /></div>
            <div><div className="small muted" style={{ marginBottom: 6 }}>Profissões aceitas (vazio = qualquer)</div><ChipSelect options={PROFESSIONS.map((p) => ({ id: p.id, label: p.label }))} value={edit.professions} onChange={(v) => setEdit({ ...edit, professions: v })} /></div>
            <label className="field">Atividades permitidas<input value={edit.activities || ''} onChange={set('activities')} placeholder="Ex.: consultas e procedimentos não invasivos" /></label>
            <label className="field">Regras da casa<textarea value={edit.rules || ''} onChange={set('rules')} placeholder="Entrada e saída, limpeza, descarte de resíduos, o que trazer…" /></label>
            <label className="row" style={{ cursor: 'pointer', alignItems: 'flex-start', gap: 12 }}>
              <input type="checkbox" checked={!!edit.instant} onChange={set('instant')} />
              <span><strong>Reserva instantânea</strong><span className="small muted" style={{ display: 'block' }}>Profissionais verificados reservam sem esperar aprovação.</span></span>
            </label>
            {edit.id && (
              <div>
                <div className="small muted" style={{ marginBottom: 6 }}>Fotos desta sala</div>
                <div className="photogrid">
                  {(edit.photos || []).map((ph, i) => (
                    <div key={ph.id} className="photo"><img src={ph.url} alt={`Foto ${i + 1}`} /><button type="button" className="icon-btn del" aria-label={`Remover foto ${i + 1}`} onClick={() => removePhoto(ph.id)}><Icon name="x" size={14} stroke={2.4} /></button></div>
                  ))}
                  <label className={'photo add' + (busy ? ' busy' : '')}><input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={addPhotos} disabled={busy} /><Icon name="plus" size={22} /><span className="tiny">{busy ? 'Enviando…' : 'Adicionar foto'}</span></label>
                </div>
              </div>
            )}
            <div className="row">
              <button type="button" className="grow" onClick={() => setEdit(null)}>Fechar</button>
              <button className="grow btn-dark" disabled={busy}>{edit.id ? 'Salvar' : 'Criar sala'}</button>
            </div>
            {edit.id && <button type="button" className="btn-ghost btn-danger" onClick={remove}>Remover sala</button>}
          </form>
        </Modal>
      )}
    </div>
  );
}
