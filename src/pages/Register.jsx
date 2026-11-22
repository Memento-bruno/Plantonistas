import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { PROFESSIONS, SPACE_TYPES } from '../shared/catalog.js';
import Icon from '../icons.jsx';
import Logo from '../Logo.jsx';

export default function Register() {
  const { login } = useApp();
  const [f, setF] = useState({ role: 'pro', name: '', email: '', phone: '', password: '', profession: 'medico', space_type: 'clinica' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api('/auth/register', { method: 'POST', body: f });
      await login(r.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="stack" onSubmit={submit} style={{ paddingTop: 20 }}>
      <Link to="/entrar" className="brandmark" style={{ textDecoration: 'none', color: 'inherit' }}><Logo size={28} /> Plantonistas</Link>
      <h1 className="display" style={{ marginBottom: 0 }}>Crie sua <b>conta</b></h1>
      <div className="seg">
        <button type="button" className={f.role === 'pro' ? 'on' : ''} onClick={() => setF({ ...f, role: 'pro' })}><Icon name="steth" size={16} /> Sou profissional</button>
        <button type="button" className={f.role === 'space' ? 'on' : ''} onClick={() => setF({ ...f, role: 'space' })}><Icon name="building" size={16} /> Tenho um espaço</button>
      </div>
      <p className="small muted">
        {f.role === 'pro'
          ? 'Encontre plantões e salas perto de você, no valor que você considera justo.'
          : 'Publique plantões (você paga o profissional) ou alugue salas (o profissional paga você).'}
      </p>
      {error && <div className="error">{error}</div>}
      <label className="field">{f.role === 'pro' ? 'Nome completo' : 'Nome do espaço ou clínica'}<input value={f.name} onChange={set('name')} required /></label>
      {f.role === 'pro' ? (
        <label className="field">Profissão
          <select value={f.profession} onChange={set('profession')}>{PROFESSIONS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
        </label>
      ) : (
        <label className="field">Tipo de espaço
          <select value={f.space_type} onChange={set('space_type')}>{SPACE_TYPES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
        </label>
      )}
      <label className="field">E-mail<input type="email" value={f.email} onChange={set('email')} required /></label>
      <label className="field">Telefone / WhatsApp<input value={f.phone} onChange={set('phone')} placeholder="(11) 99999-9999" /></label>
      <label className="field">Senha<input type="password" value={f.password} onChange={set('password')} minLength={6} required /></label>
      <button className="btn-dark btn-block btn-lg" disabled={busy}>Criar conta</button>
      <p className="center small">Já tem conta? <Link to="/entrar">Entrar</Link></p>
    </form>
  );
}
