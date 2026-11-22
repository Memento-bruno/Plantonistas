import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { Empty, shrinkImage } from '../components.jsx';
import Icon from '../icons.jsx';

const STATUS = { ok: ['Em dia', 'ok'], vencendo: ['Vence em breve', 'warn'], vencido: ['Vencido', 'urgent'] };
const brDate = (d) => d.split('-').reverse().join('/');
const readFile = (file) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(new Error('Não foi possível ler o arquivo.')); r.readAsDataURL(file); });

export async function openDocument(id, toast) {
  try {
    const r = await api(`/documents/${id}/file`);
    const blob = await (await fetch(r.data)).blob();
    window.open(URL.createObjectURL(blob), '_blank', 'noopener');
  } catch (e) {
    toast(e.message);
  }
}

export function DocList({ items, onRemove, toast }) {
  return (
    <div className="rows">
      {items.map((d) => {
        const [label, cls] = STATUS[d.status];
        return (
          <div key={d.id} className="rowcard" style={{ cursor: 'default', alignItems: 'flex-start' }}>
            <div className="tile"><Icon name={d.type === 'pix' ? 'money' : 'file'} size={20} /></div>
            <div className="grow">
              <div className="title">{d.label}</div>
              {d.number && <div className="small">{d.number}</div>}
              <div className="small muted">{d.valid_until ? `Validade: ${brDate(d.valid_until)}` : 'Sem validade'}</div>
              <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                {d.valid_until && <span className={'chip ' + cls}>{label}</span>}
                {d.has_file && <button type="button" className="btn-sm" onClick={() => openDocument(d.id, toast)}>Abrir arquivo</button>}
                {onRemove && <button type="button" className="btn-sm btn-ghost btn-danger" onClick={() => onRemove(d.id)}>Remover</button>}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Cadastro único de documentos: enviados uma vez, com validade, e mostrados ao outro lado só depois do match.
export default function Documents() {
  const { me, toast } = useApp();
  const navigate = useNavigate();
  const isPro = me.user.role === 'pro';
  const [items, setItems] = useState(null);
  const [types, setTypes] = useState({});
  const [f, setF] = useState({ type: isPro ? 'registro' : 'cnpj', number: '', valid_until: '', file: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { api('/me/documents').then((r) => { setItems(r.items); setTypes(r.types); }).catch((e) => setError(e.message)); }, []);

  const proTypes = ['registro', 'rqe', 'diploma', 'certidao', 'curso', 'cnpj', 'pix', 'outro'];
  const spaceTypes = ['cnpj', 'alvara', 'vigilancia', 'pix', 'outro'];
  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      let data = null;
      if (f.file) data = f.file.type === 'application/pdf' ? await readFile(f.file) : await shrinkImage(f.file, 1600, 0.82);
      const r = await api('/me/documents', { method: 'POST', body: { type: f.type, number: f.number, valid_until: f.valid_until || null, data, file_name: f.file?.name } });
      setItems(r.items);
      setF({ ...f, number: '', valid_until: '', file: null });
      e.target.reset();
      toast('Documento salvo.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id) => setItems((await api(`/me/documents/${id}`, { method: 'DELETE' })).items);

  return (
    <div className="stack">
      <button className="btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => navigate('/perfil')}><Icon name="back" size={16} /> Perfil</button>
      <h1 className="display" style={{ marginBottom: 0 }}>Seus <b>documentos</b></h1>
      <p className="small muted" style={{ margin: 0 }}>Envie uma vez só. {isPro ? 'A clínica ou o locador' : 'O profissional'} só vê depois do match, e avisamos 30 dias antes de vencer.</p>
      {error && <div className="error">{error}</div>}
      {items && items.length === 0 && <Empty icon="file" title="Nenhum documento ainda"><p className="small">{isPro ? 'Comece pela carteira do conselho e pela chave PIX.' : 'Comece pelo CNPJ e pelo alvará.'}</p></Empty>}
      {items && items.length > 0 && <DocList items={items} onRemove={remove} toast={toast} />}

      <form className="card stack" onSubmit={add}>
        <h3 style={{ margin: 0 }}>Adicionar documento</h3>
        <label className="field">Tipo
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{(isPro ? proTypes : spaceTypes).map((t) => <option key={t} value={t}>{types[t] || t}</option>)}</select>
        </label>
        <label className="field">{f.type === 'pix' ? 'Chave PIX' : 'Número ou descrição'}<input value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} placeholder={f.type === 'pix' ? 'CPF, CNPJ, e-mail, telefone ou chave aleatória' : f.type === 'rqe' ? 'Ex.: RQE 12345 (Pediatria)' : 'Ex.: número do registro'} /></label>
        {f.type !== 'pix' && (
          <>
            <label className="field">Validade (se tiver)<input type="date" value={f.valid_until} onChange={(e) => setF({ ...f, valid_until: e.target.value })} /></label>
            <label className="field">Arquivo (foto ou PDF de até 1 MB)<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setF({ ...f, file: e.target.files[0] || null })} /></label>
          </>
        )}
        <button className="btn-dark btn-block" disabled={busy}>{busy ? 'Salvando…' : 'Salvar documento'}</button>
      </form>
    </div>
  );
}
