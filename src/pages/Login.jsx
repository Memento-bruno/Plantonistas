import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { Modal, useGeolocation } from '../components.jsx';
import Icon from '../icons.jsx';
import Logo from '../Logo.jsx';

const DEMOS = [
  { email: 'ana@demo.com', icon: 'steth', title: 'Sou profissional', desc: 'Encontre plantões e salas perto de você, no valor que você quer receber.', who: 'Entrar como Dra. Ana Souza, médica' },
  { email: 'clinica@demo.com', icon: 'building', title: 'Sou uma clínica', desc: 'Publique plantões e encontre quem cobre a sua agenda, do mais perto ao mais longe.', who: 'Entrar como Clínica Vida Plena' },
  { email: 'salas@demo.com', icon: 'door', title: 'Alugo salas', desc: 'Ofereça consultórios por turno para profissionais que atendem os próprios pacientes.', who: 'Entrar como Espaço Saúde Coworking' },
];

export default function Login() {
  const { login, meta, setMeta, toast } = useApp();
  const [mode, setMode] = useState(null); // null | 'login' | 'demos'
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
    toast('Pronto! As demos agora estão perto de você.');
  };

  return (
    <div className="welcome">
      <div className="row between">
        <div className="brandmark"><Logo size={30} /><span style={{ fontSize: '1.1rem' }}>Plantonistas</span></div>
        <button className="btn-sm" onClick={() => setMode('demos')}><Icon name="cards" size={16} /> Demos</button>
      </div>

      <div className="art">
        <div className="orb"><Logo size={64} /></div>
        <div className="float" style={{ left: 16, top: 22 }}><Icon name="pin" size={14} /> 2,4 km de você</div>
        <div className="float" style={{ right: 16, top: 70 }}><Icon name="heart" size={14} /> Deu match!</div>
        <div className="float" style={{ left: 28, bottom: 22 }}><Icon name="money" size={14} /> Você recebe R$ 1.360</div>
      </div>

      <h1 className="display">Plantões e salas de saúde,<br /><b>perto de você</b></h1>
      <p className="muted">Clínicas encontram quem cobre a agenda do dia. Profissionais escolhem onde e por quanto atender. Donos de consultório ocupam as salas paradas.</p>

      <div className="stack" style={{ marginTop: 20 }}>
        <Link to="/cadastro" className="btn btn-dark btn-block btn-lg">Começar agora <Icon name="chevron" size={18} /></Link>
        <button className="btn-block btn-lg" onClick={() => setMode('login')}>Já tenho conta</button>
      </div>

      <div className="section-title"><h2>Como funciona</h2></div>
      <div className="rows">
        {[
          ['map', 'Busca por proximidade', 'Vagas e profissionais ordenados pela distância real, dentro do raio que você escolhe.'],
          ['heart', 'Match dos dois lados', 'A clínica e o profissional demonstram interesse. Só com match o contato é liberado.'],
          ['money', 'Preço transparente', 'Você vê quanto a clínica paga, a taxa da plataforma e quanto o profissional recebe.'],
          ['bolt', 'Urgente, estilo Uber', 'Faltou alguém hoje? A vaga urgente vai para todos por perto e o primeiro que aceitar leva.'],
        ].map(([ic, t, d]) => (
          <div key={t} className="rowcard" style={{ cursor: 'default', alignItems: 'flex-start' }}>
            <div className="tile"><Icon name={ic} /></div>
            <div className="grow"><div className="title">{t}</div><div className="small muted">{d}</div></div>
          </div>
        ))}
      </div>

      <div className="card center" style={{ marginTop: 18 }}>
        <p style={{ fontWeight: 600, marginBottom: 4 }}>Quer ver por dentro?</p>
        <p className="small muted">Experimente o app como clínica, locador ou profissional, com dados de exemplo.</p>
        <button className="btn-primary btn-block" style={{ marginTop: 8 }} onClick={() => setMode('demos')}><Icon name="cards" /> Abrir demos</button>
      </div>
      <p className="center tiny muted" style={{ margin: '20px 0 8px' }}>Versão de testes · Plantonistas</p>

      {mode === 'login' && (
        <Modal onClose={() => setMode(null)}>
          <form className="stack" onSubmit={(e) => { e.preventDefault(); doLogin(email, password); }}>
            <div className="row between"><h2 style={{ margin: 0 }}>Entrar</h2><button type="button" className="icon-btn" onClick={() => setMode(null)} aria-label="Fechar"><Icon name="x" /></button></div>
            {error && <div className="error">{error}</div>}
            <label className="field">E-mail<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
            <label className="field">Senha<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></label>
            <button className="btn-dark btn-block btn-lg" disabled={busy}>Entrar</button>
            <p className="center small">Ainda não tem conta? <Link to="/cadastro">Cadastre-se</Link></p>
          </form>
        </Modal>
      )}

      {mode === 'demos' && (
        <Modal onClose={() => setMode(null)}>
          <div className="stack">
            <div className="row between">
              <h2 style={{ margin: 0 }}>Escolha uma demo</h2>
              <button className="icon-btn" onClick={() => setMode(null)} aria-label="Fechar"><Icon name="x" /></button>
            </div>
            {error && <div className="error">{error}</div>}
            <div className="rows">
              {DEMOS.map((d) => (
                <button key={d.email} className="rowcard" style={{ width: '100%', textAlign: 'left', font: 'inherit' }} disabled={busy} onClick={() => doLogin(d.email, meta?.demo_password || 'demo123')}>
                  <div className="tile"><Icon name={d.icon} /></div>
                  <div className="grow">
                    <div className="title">{d.title}</div>
                    <div className="small muted">{d.desc}</div>
                    <div className="tiny" style={{ color: 'var(--brand-deep)', marginTop: 4, fontWeight: 600 }}>{d.who}</div>
                  </div>
                  <span className="chev"><Icon name="chevron" size={16} /></span>
                </button>
              ))}
            </div>
            <div className="notice small">
              Os dados de exemplo estão em <strong>{meta?.center?.label}</strong>. Em outra cidade? Traga tudo para perto de você para testar a busca por proximidade.
            </div>
            {geo.error && <div className="error small">{geo.error}</div>}
            <button className="btn-block" onClick={recenter} disabled={geo.loading}><Icon name="gps" size={18} /> {geo.loading ? 'Localizando…' : 'Trazer as demos para perto de mim'}</button>
            <button className="btn-ghost btn-sm btn-block" disabled={busy} onClick={() => doLogin('admin@demo.com', meta?.demo_password || 'demo123')}>
              <Icon name="settings" size={16} /> Painel da equipe Plantonistas
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
