import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, brl } from '../api.js';
import { useApp, homeFor } from '../App.jsx';
import { PROFESSIONS, SPACE_TYPES, STRUCTURE_ITEMS, DAYS, SHIFTS, UFS, councilFor } from '../shared/catalog.js';
import { MapPicker, ChipSelect, useGeolocation, RatingChip, Avatar, VerifiedChip, shrinkImage, CANCEL_POLICY } from '../components.jsx';
import Icon from '../icons.jsx';

export default function Profile() {
  const { me, setMe, toast, logout } = useApp();
  const [leaving, setLeaving] = useState(false);
  const navigate = useNavigate();
  const isPro = me.user.role === 'pro';
  const p = me.profile || {};
  const [f, setF] = useState({
    name: me.user.name, phone: me.user.phone || '',
    ...(isPro
      ? {
          profession: p.profession || 'medico', specialties: p.specialties || [], council: p.council || councilFor(p.profession || 'medico'),
          reg_number: p.reg_number || '', reg_uf: p.reg_uf || 'SP', bio: p.bio || '', education: p.education || '',
          experience: p.experience || '', procedures: p.procedures || '', radius_km: p.radius_km ?? 15, min_rate: p.min_rate ?? '',
          available_days: p.available_days || [], available_shifts: p.available_shifts || [],
        }
      : {
          space_type: p.space_type || 'clinica', description: p.description || '', address: p.address || '',
          structure: p.structure || [], specialties_offered: p.specialties_offered || [], specialties_sought: p.specialties_sought || [],
          policy: { cancel: p.policy?.cancel || 'moderada', deposit: p.policy?.deposit || '', units: (p.policy?.units || []).join(', ') },
        }),
    lat: p.lat ?? null, lng: p.lng ?? null, city_label: p.city_label || '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const geo = useGeolocation();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const prof = PROFESSIONS.find((x) => x.id === f.profession);
  const allSpecialties = [...new Set(PROFESSIONS.flatMap((x) => x.specialties))];

  const useMyLocation = async () => {
    const pos = await geo.locate();
    if (pos) setF((s) => ({ ...s, ...pos }));
  };

  const photos = me.profile?.photo_items || [];
  const [uploading, setUploading] = useState(false);
  const addPhotos = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of files) {
        const data = await shrinkImage(file);
        setMe(await api('/me/photos', { method: 'POST', body: { data } }));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };
  const removePhoto = async (id) => {
    try { setMe(await api(`/me/photos/${id}`, { method: 'DELETE' })); } catch (err) { setError(err.message); }
  };

  const save = async (e) => {
    e.preventDefault();
    if (f.lat == null) return setError('Marque sua localização no mapa (ou use o GPS) para aparecer na busca por proximidade.');
    if (!isPro && photos.length === 0) return setError('Adicione pelo menos uma foto do local de trabalho. Sem fotos não dá para publicar vagas nem salas.');
    setBusy(true);
    setError(null);
    try {
      const was = me.profile_complete;
      const m = await api('/me/profile', { method: 'PUT', body: isPro ? f : { ...f, policy: { ...f.policy, units: f.policy.units.split(',') } } });
      setMe(m);
      toast('Perfil salvo.');
      if (!was) navigate(homeFor(m));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="stack" onSubmit={save}>
      <h1 className="display" style={{ marginBottom: 0 }}>Seu <b>perfil</b></h1>
      {!me.profile_complete && (
        <div className="notice">Bem-vindo(a)! Complete seu perfil{isPro ? '' : ', adicione fotos do local'} e marque sua localização para começar a {isPro ? 'receber vagas próximas' : 'encontrar profissionais próximos'}.</div>
      )}
      <div className="card row">
        <Avatar name={f.name} space={!isPro} lg />
        <div className="grow">
          <h2 style={{ margin: 0 }}>{f.name}</h2>
          <div className="muted small">{me.user.email}</div>
          <div className="row" style={{ marginTop: 6 }}>
            <RatingChip rating={p.rating} />
            <VerifiedChip verified={me.user.verified} />
          </div>
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="card stack">
        <h3>Dados {isPro ? 'pessoais' : 'do espaço'}</h3>
        <label className="field">{isPro ? 'Nome' : 'Nome do espaço'}<input value={f.name} onChange={set('name')} required /></label>
        <label className="field">Telefone / WhatsApp<input value={f.phone} onChange={set('phone')} /></label>
        {isPro ? (
          <>
            <label className="field">Profissão
              <select value={f.profession} onChange={(e) => setF({ ...f, profession: e.target.value, council: councilFor(e.target.value), specialties: [] })}>
                {PROFESSIONS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
              </select>
            </label>
            <div className="grid3">
              <label className="field">Conselho<input value={f.council} onChange={set('council')} /></label>
              <label className="field">Nº registro<input value={f.reg_number} onChange={set('reg_number')} inputMode="numeric" /></label>
              <label className="field">UF<select value={f.reg_uf} onChange={set('reg_uf')}>{UFS.map((u) => <option key={u}>{u}</option>)}</select></label>
            </div>
            <div>
              <div className="small muted" style={{ fontWeight: 600, marginBottom: 6 }}>Especialidades</div>
              <ChipSelect options={prof?.specialties || []} value={f.specialties} onChange={(v) => setF({ ...f, specialties: v })} />
            </div>
          </>
        ) : (
          <>
            <label className="field">Tipo de espaço
              <select value={f.space_type} onChange={set('space_type')}>{SPACE_TYPES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
            </label>
            <label className="field">Descrição<textarea value={f.description} onChange={set('description')} placeholder="O que é o espaço, quantas salas, público atendido…" /></label>
          </>
        )}
      </div>

      {isPro ? (
        <div className="card stack">
          <h3>Currículo</h3>
          <label className="field">Sobre você<textarea value={f.bio} onChange={set('bio')} /></label>
          <label className="field">Formação<textarea value={f.education} onChange={set('education')} /></label>
          <label className="field">Experiência<textarea value={f.experience} onChange={set('experience')} /></label>
          <label className="field">Procedimentos que realiza<textarea value={f.procedures} onChange={set('procedures')} /></label>
        </div>
      ) : (
        <div className="card stack">
          <h3>Estrutura e especialidades</h3>
          <div>
            <div className="small muted" style={{ fontWeight: 600, marginBottom: 6 }}>Estrutura disponível</div>
            <ChipSelect options={STRUCTURE_ITEMS} value={f.structure} onChange={(v) => setF({ ...f, structure: v })} />
          </div>
          <div>
            <div className="small muted" style={{ fontWeight: 600, marginBottom: 6 }}>Especialidades que atende</div>
            <ChipSelect options={allSpecialties} value={f.specialties_offered} onChange={(v) => setF({ ...f, specialties_offered: v })} />
          </div>
          <div>
            <div className="small muted" style={{ fontWeight: 600, marginBottom: 6 }}>Especialistas que busca</div>
            <ChipSelect options={allSpecialties} value={f.specialties_sought} onChange={(v) => setF({ ...f, specialties_sought: v })} />
          </div>
        </div>
      )}

      {isPro && (
        <div className="card stack">
          <h3>Preferências de plantão</h3>
          <label className="field">Valor mínimo por plantão (o que você quer receber)
            <input type="number" min="0" step="10" value={f.min_rate} onChange={set('min_rate')} placeholder="Ex.: 1200" />
          </label>
          <p className="small muted">Você só vê plantões em que o valor líquido (depois da taxa de {me.fee_pct}%) é de pelo menos {brl(Number(f.min_rate) || 0)}. Dá para ver os demais e mandar contraproposta.</p>
          <label className="field">Raio de deslocamento: <strong>{f.radius_km} km</strong>
            <input type="range" min="2" max="60" step="1" value={f.radius_km} onChange={(e) => setF({ ...f, radius_km: Number(e.target.value) })} />
          </label>
          <div>
            <div className="small muted" style={{ fontWeight: 600, marginBottom: 6 }}>Dias disponíveis</div>
            <ChipSelect options={DAYS} value={f.available_days} onChange={(v) => setF({ ...f, available_days: v })} />
          </div>
          <div>
            <div className="small muted" style={{ fontWeight: 600, marginBottom: 6 }}>Turnos</div>
            <ChipSelect options={SHIFTS} value={f.available_shifts} onChange={(v) => setF({ ...f, available_shifts: v })} />
          </div>
        </div>
      )}

      {!isPro && (
        <div className="card stack">
          <div className="row between">
            <h3 style={{ margin: 0 }}>Fotos do local de trabalho</h3>
            <span className={'chip ' + (photos.length ? 'ok' : 'warn')}>{photos.length ? `${photos.length} de 8` : 'Obrigatório'}</span>
          </div>
          <p className="small muted" style={{ margin: 0 }}>Mostre a recepção, os consultórios e as salas. É obrigatório ter pelo menos uma foto para publicar; a primeira vira a capa.</p>
          <div className="photogrid">
            {photos.map((ph, i) => (
              <div key={ph.id} className="photo">
                <img src={ph.url} alt={`Foto ${i + 1}`} />
                {i === 0 && <span className="chip glass cover">Capa</span>}
                <button type="button" className="icon-btn del" aria-label={`Remover foto ${i + 1}`} onClick={() => removePhoto(ph.id)}><Icon name="x" size={14} stroke={2.4} /></button>
              </div>
            ))}
            {photos.length < 8 && (
              <label className={'photo add' + (uploading ? ' busy' : '')}>
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={addPhotos} disabled={uploading} />
                <Icon name="plus" size={22} />
                <span className="tiny">{uploading ? 'Enviando…' : 'Adicionar foto'}</span>
              </label>
            )}
          </div>
        </div>
      )}

      {!isPro && (
        <div className="card stack">
          <h3 style={{ margin: 0 }}>Regras e unidades</h3>
          <label className="field">Política de cancelamento das salas
            <select value={f.policy.cancel} onChange={(e) => setF({ ...f, policy: { ...f.policy, cancel: e.target.value } })}>
              {Object.entries(CANCEL_POLICY).map(([k, [t, d]]) => <option key={k} value={k}>{t}: {d}</option>)}
            </select>
          </label>
          <label className="field">Caução por reserva de sala (R$, opcional)
            <input type="number" min="0" step="any" value={f.policy.deposit} onChange={(e) => setF({ ...f, policy: { ...f.policy, deposit: e.target.value } })} placeholder="0" />
          </label>
          <label className="field">Unidades (separe por vírgula)
            <input value={f.policy.units} onChange={(e) => setF({ ...f, policy: { ...f.policy, units: e.target.value } })} placeholder="Ex.: Matriz Pinheiros, Unidade Santo André" />
          </label>
          <p className="small muted" style={{ margin: 0 }}>As unidades aparecem na hora de publicar e separam os custos no relatório.</p>
        </div>
      )}

      <div className="card stack">
        <h3>Localização</h3>
        {!isPro && <label className="field">Endereço (só aparece depois do match)<input value={f.address} onChange={set('address')} placeholder="Rua, número" /></label>}
        <label className="field">Bairro / cidade<input value={f.city_label} onChange={set('city_label')} placeholder="Ex.: Pinheiros, São Paulo" /></label>
        <button type="button" onClick={useMyLocation} disabled={geo.loading}><Icon name="gps" size={18} /> {geo.loading ? 'Localizando…' : 'Usar minha localização atual'}</button>
        {geo.error && <div className="error small">{geo.error}</div>}
        <p className="small muted">Ou toque no mapa para marcar {isPro ? 'de onde você sai. Clínicas só veem a sua região, nunca o ponto exato' : 'onde fica o espaço'}.</p>
        <MapPicker lat={f.lat} lng={f.lng} radiusKm={isPro ? f.radius_km : null} onChange={(lat, lng) => setF((s) => ({ ...s, lat, lng }))} />
      </div>

      <div className="card stack">
        <h3 style={{ margin: 0 }}>Documentos e verificação</h3>
        <p className="small muted" style={{ margin: 0 }}>{isPro ? `Seu registro (${f.council || 'conselho'} ${f.reg_number || ''}/${f.reg_uf || ''}) é conferido pela nossa equipe no site do conselho.` : 'CNPJ, alvará e chave PIX ficam guardados aqui.'}</p>
        <div className="row wrap" style={{ gap: 8 }}>
          <span className={'chip ' + (me.user.verified ? 'ok' : 'warn')}><Icon name="shield" size={13} /> {me.user.verified ? 'Cadastro verificado' : 'Verificação em análise'}</span>
        </div>
        <Link to="/documentos" className="btn btn-block"><Icon name="file" size={18} /> Meus documentos</Link>
        {!isPro && <Link to="/salas" className="btn btn-block"><Icon name="door" size={18} /> Cadastro de salas</Link>}
        {!isPro && <Link to="/equipe" className="btn btn-block"><Icon name="users" size={18} /> Equipe fixa e gestores</Link>}
        {!isPro && <Link to="/relatorio" className="btn btn-block"><Icon name="money" size={18} /> Relatório financeiro</Link>}
        {isPro && <Link to="/agenda" className="btn btn-block"><Icon name="calendar" size={18} /> Agenda e ganhos</Link>}
        {isPro && <Link to="/repasses" className="btn btn-block"><Icon name="users" size={18} /> Repasses de colegas</Link>}
      </div>

      <button className="btn-dark btn-block btn-lg" disabled={busy}>{busy ? 'Salvando…' : 'Salvar perfil'}</button>
      <button type="button" className="btn-ghost btn-block btn-danger" onClick={() => (leaving ? logout() : setLeaving(true))} onBlur={() => setLeaving(false)}>
        <Icon name="logout" size={18} /> {leaving ? 'Toque de novo para sair' : 'Sair da conta'}
      </button>
    </form>
  );
}
