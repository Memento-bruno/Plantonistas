import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Routes, Route, Navigate, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { api, getToken, setToken } from './api.js';
import Login from './pages/Login.jsx';
import PublicListing from './pages/PublicListing.jsx';
import Notifications from './pages/Notifications.jsx';
import Documents from './pages/Documents.jsx';
import Rooms from './pages/Rooms.jsx';
import Handoffs from './pages/Handoffs.jsx';
import Team from './pages/Team.jsx';
import Agenda from './pages/Agenda.jsx';
import Report from './pages/Report.jsx';
import Register from './pages/Register.jsx';
import Profile from './pages/Profile.jsx';
import Feed from './pages/Feed.jsx';
import MyListings from './pages/MyListings.jsx';
import ListingForm from './pages/ListingForm.jsx';
import Candidates from './pages/Candidates.jsx';
import Matches from './pages/Matches.jsx';
import MatchDetail from './pages/MatchDetail.jsx';
import ProView from './pages/ProView.jsx';
import Admin from './pages/Admin.jsx';
import Home from './pages/Home.jsx';
import MapPage from './pages/MapPage.jsx';
import Icon from './icons.jsx';
import Logo from './Logo.jsx';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export default function App() {
  const [me, setMe] = useState(null);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToastMsg] = useState(null);
  const navigate = useNavigate();

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const refreshMe = useCallback(async () => {
    if (!getToken()) {
      setMe(null);
      return null;
    }
    try {
      const m = await api('/me');
      setMe(m);
      return m;
    } catch (e) {
      if (e.status === 401) setToken(null);
      setMe(null);
      return null;
    }
  }, []);

  useEffect(() => {
    Promise.all([api('/meta').then(setMeta).catch(() => {}), refreshMe()]).finally(() => setLoading(false));
  }, [refreshMe]);

  const login = async (token) => {
    setToken(token);
    const m = await refreshMe();
    navigate(homeFor(m));
  };

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setToken(null);
    setMe(null);
    navigate('/entrar');
  };

  if (loading) return <div className="app"><div className="empty">Carregando…</div></div>;

  const ctx = { me, meta, setMe, refreshMe, login, logout, toast: showToast, setMeta };

  return (
    <Ctx.Provider value={ctx}>
      <div className={'app' + (me && me.user.role !== 'admin' ? ' has-nav' : '')}>
        {me && <TopBar />}
        <main>
          <Routes>
            <Route path="/entrar" element={me ? <Navigate to={homeFor(me)} /> : <Login />} />
            <Route path="/cadastro" element={me ? <Navigate to={homeFor(me)} /> : <Register />} />
            <Route path="/v/:id" element={<PublicListing />} />
            <Route path="/*" element={me ? <Authed /> : <Navigate to="/entrar" />} />
          </Routes>
        </main>
        {me && me.user.role !== 'admin' && <BottomNav />}
        {toast && <div className="toast">{toast}</div>}
      </div>
    </Ctx.Provider>
  );
}

export function homeFor(m) {
  if (!m) return '/entrar';
  if (m.user.role === 'admin') return '/admin';
  if (!m.profile_complete) return '/perfil';
  return '/inicio';
}

function Authed() {
  const { me } = useApp();
  const role = me.user.role;
  const loc = useLocation();
  if (role !== 'admin' && !me.profile_complete && loc.pathname !== '/perfil') return <Navigate to="/perfil" />;
  return (
    <Routes>
      <Route path="/perfil" element={<Profile />} />
      <Route path="/avisos" element={<Notifications />} />
      {role !== 'admin' && <Route path="/documentos" element={<Documents />} />}
      {role === 'space' && <Route path="/salas" element={<Rooms />} />}
      {role === 'space' && <Route path="/equipe" element={<Team />} />}
      {role === 'space' && <Route path="/relatorio" element={<Report />} />}
      {role === 'pro' && <Route path="/repasses" element={<Handoffs />} />}
      {role === 'pro' && <Route path="/agenda" element={<Agenda />} />}
      <Route path="/matches" element={<Matches />} />
      <Route path="/matches/:id" element={<MatchDetail />} />
      <Route path="/profissional/:id" element={<ProView />} />
      {role !== 'admin' && <Route path="/inicio" element={<Home />} />}
      {role !== 'admin' && <Route path="/mapa" element={<MapPage />} />}
      {role === 'pro' && <Route path="/explorar" element={<Feed />} />}
      {role === 'space' && <Route path="/vagas" element={<MyListings />} />}
      {role === 'space' && <Route path="/vagas/nova" element={<ListingForm />} />}
      {role === 'space' && <Route path="/vagas/:id/editar" element={<ListingForm />} />}
      {role === 'space' && <Route path="/vagas/:id" element={<Candidates />} />}
      {role === 'admin' && <Route path="/admin" element={<Admin />} />}
      <Route path="*" element={<Navigate to={homeFor(me)} />} />
    </Routes>
  );
}

function TopBar() {
  const { me, logout } = useApp();
  const unread = useUnread();
  return (
    <header className="greet">
      <div className="brandmark"><Logo size={28} /><span>Plantonistas</span></div>
      <div className="tools">
        {me.user.role !== 'admin' && (
          <NavLink to="/avisos" className="btn icon-btn" aria-label={unread ? `Avisos: ${unread} novos` : 'Avisos'}>
            <Icon name="bell" />
            {unread > 0 && <span className="badge">{unread}</span>}
          </NavLink>
        )}
        {me.user.role === 'admin' && <button className="icon-btn" onClick={logout} aria-label="Sair" title="Sair"><Icon name="logout" /></button>}
      </div>
    </header>
  );
}

function useUnread() {
  const [n, setN] = useState(0);
  const loc = useLocation();
  useEffect(() => {
    let alive = true;
    const tick = () => api('/notifications/count').then((r) => alive && setN(r.unread)).catch(() => {});
    tick();
    const t = setInterval(tick, 30000);
    return () => { alive = false; clearInterval(t); };
  }, [loc.pathname]);
  return n;
}

function usePendingMatches() {
  const [pending, setPending] = useState(0);
  const loc = useLocation();
  useEffect(() => {
    api('/matches')
      .then((r) => setPending(r.items.filter((m) => m.status === 'match').length))
      .catch(() => {});
  }, [loc.pathname]);
  return pending;
}

function BottomNav() {
  const { me } = useApp();
  const pending = usePendingMatches();
  const isRooms = me.profile?.space_type === 'sala_avulsa';
  const items = me.user.role === 'pro'
    ? [['/inicio', 'home', 'Início'], ['/mapa', 'map', 'Mapa'], ['/explorar', 'cards', 'Explorar'], ['/matches', 'chat', 'Matches'], ['/perfil', 'user', 'Perfil']]
    : [['/inicio', 'home', 'Início'], ['/vagas', 'calendar', isRooms ? 'Salas' : 'Escala'], ['/vagas/nova', 'plus', 'Publicar'], ['/mapa', 'map', 'Mapa', 'wide-only'], ['/matches', 'chat', isRooms ? 'Reservas' : 'Matches'], ['/perfil', 'building', 'Perfil']];
  return (
    <nav className="bottomnav">
      <div className="nav-brand"><Logo size={28} /><span>Plantonistas</span></div>
      {items.map(([to, ico, label, cls]) => (
        <NavLink key={to} to={to} end className={cls}>
          <span className="ico"><Icon name={ico} size={20} /></span>
          {label}
          {to === '/matches' && pending > 0 && <span className="badge">{pending}</span>}
        </NavLink>
      ))}
    </nav>
  );
}
