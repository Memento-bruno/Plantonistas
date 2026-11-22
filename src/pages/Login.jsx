import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { useGeolocation } from '../components.jsx';

export default function Login() {
  const { login, meta, setMeta, toast } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const geo = useGeolocation();

  const doLogin = async (em, pw) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api('/auth/login', { method: 'POST', body: { email: em, password: pw } });
      await login(r.token);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const recenter = async () => {
    const pos = await geo.locate();
    if (!pos) return;
    await api('/demo/recenter', { method: 'POST', body: { ...pos, label: 'Perto de você' } });
    setMeta(await api('/meta'));
    toast('Pronto! Os dados de demonstração agora estão perto de você.');
  };

  return (
    <div className="stack">
      <div className="login-hero">
        <img src="/icon.svg" alt="" />
        <h1 style={{ marginTop: 12 }}>Plantonistas</h1>
        <p className="muted">Plantões e salas para profissionais de saúde, perto de você.</p>
      </div>

      <form className="card stack" onSubmit={(e) => { e.preventDefault(); doLogin(email, password); }}>
        <h2>Entrar</h2>
        {error && <div className="error">{error}</div>}
        <label className="field">E-mail<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
        <label className="field">Senha<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></label>
        <button className="btn-primary btn-block" disabled={busy}>Entrar</button>
        <p className="center small">Ainda não tem conta? <Link to="/cadastro">Cadastre-se</Link></p>
      </form>

      {meta?.demo_accounts && (
        <div className="card stack">
          <h2>Versão de testes</h2>
          <p className="small muted">Entre com uma conta de demonstração com um toque (senha de todas: <strong>{meta.demo_password}</strong>).</p>
          <div>
            {meta.demo_accounts.map((a) => (
              <button key={a.email} className="demo-btn" disabled={busy} onClick={() => doLogin(a.email, meta.demo_password)}>
                <span><strong>{a.label}</strong><br /><span className="small muted">{a.role}</span></span>
                <span>→</span>
              </button>
            ))}
          </div>
          <div className="notice small">
            Os dados de demonstração estão em <strong>{meta.center?.label}</strong>. Se você estiver em outra cidade, traga tudo para perto de você para testar a busca por proximidade.
          </div>
          {geo.error && <div className="error small">{geo.error}</div>}
          <button className="btn-block" onClick={recenter} disabled={geo.loading}>📍 {geo.loading ? 'Localizando…' : 'Trazer a demo para perto de mim'}</button>
        </div>
      )}
    </div>
  );
}
