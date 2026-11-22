import React, { useEffect, useRef, useState } from 'react';
import Icon from './icons.jsx';
import Logo from './Logo.jsx';

// Cena animada da página inicial: mapa que se desenha, raio pulsando,
// pinos caindo, cartão de vaga sendo "curtido" e chips flutuando.
const CARDS = [
  { kind: 'plantao', title: 'Plantão 12h · Clínica geral', place: 'Clínica Vida Plena · 2 km', price: 'R$ 1.360', urgent: false },
  { kind: 'sala', title: 'Sala com maca · Manhã', place: 'Espaço Saúde · 1,5 km', price: 'R$ 120', urgent: false },
  { kind: 'plantao', title: 'Plantão noturno · PA', place: 'PA Saúde 24h · 4 km', price: 'R$ 1.700', urgent: true },
];

export function HeroScene() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % CARDS.length), 3600);
    return () => clearInterval(t);
  }, []);
  const c = CARDS[i];
  return (
    <div className="scene" aria-hidden="true">
      <svg className="streets" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">
        <path d="M-10 70 C 80 60, 140 110, 230 90 S 360 40, 420 60" />
        <path d="M-10 190 C 90 170, 170 230, 260 200 S 380 160, 420 180" />
        <path d="M90 -10 C 100 80, 70 160, 110 310" />
        <path d="M250 -10 C 230 90, 290 170, 260 310" />
        <path className="thin" d="M-10 130 L 420 140" />
        <path className="thin" d="M170 -10 L 185 310" />
        <path className="thin" d="M330 -10 L 345 310" />
      </svg>
      <div className="ring r1" />
      <div className="ring r2" />
      <div className="me-dot" />
      <div className="pin p1" style={{ '--c': '#3f8f5f' }}><Icon name="plus" size={13} stroke={2.6} /></div>
      <div className="pin p2" style={{ '--c': '#5a6f9c' }}><Icon name="door" size={12} stroke={2.4} /></div>
      <div className="pin p3" style={{ '--c': '#c84b45' }}><Icon name="bolt" size={12} stroke={2.4} /></div>
      <div className="pin p4" style={{ '--c': '#3f8f5f' }}><Icon name="plus" size={13} stroke={2.6} /></div>
      <div className="pin p5" style={{ '--c': '#5a6f9c' }}><Icon name="door" size={12} stroke={2.4} /></div>

      <div className="orb"><Logo size={46} /></div>

      <div className="float f1"><Icon name="pin" size={14} /> 2,4 km de você</div>
      <div className="float f2"><Icon name="heart" size={14} style={{ fill: 'currentColor' }} /> Deu match!</div>

      <div className="mini" key={i}>
        <div className={'mini-tile ' + (c.urgent ? 'urgent' : c.kind)}>
          <Icon name={c.urgent ? 'bolt' : c.kind === 'sala' ? 'door' : 'steth'} size={18} />
        </div>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="mini-t">{c.title}</div>
          <div className="mini-s">{c.place}</div>
        </div>
        <div className="mini-p">{c.price}</div>
        <div className="mini-stamp"><Icon name="heart" size={14} style={{ fill: 'currentColor' }} /></div>
      </div>
    </div>
  );
}

// Palavra que troca no título.
export function RotatingWord({ words, interval = 2200 }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % words.length), interval);
    return () => clearInterval(t);
  }, [words.length, interval]);
  return (
    <span className="rotator">
      <b key={i} className="rot-word">{words[i]}</b>
    </span>
  );
}

// Revela o conteúdo quando entra na tela.
export function Reveal({ children, delay = 0, className = '' }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!('IntersectionObserver' in window)) return setShown(true);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={'reveal ' + (shown ? 'in ' : '') + className} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

// Para quem: troca sozinho entre os três públicos, com barra de progresso.
const AUDIENCES = [
  { icon: 'steth', who: 'Profissionais', head: 'Escolha onde e por quanto atender', points: ['Só vê plantões que pagam o seu mínimo', 'Vagas ordenadas pela distância de você', 'Urgente? Aceite com um toque'] },
  { icon: 'building', who: 'Clínicas', head: 'Cubra a agenda do dia sem correria', points: ['Profissionais compatíveis, do mais perto ao mais longe', 'Registro no conselho verificado', 'Vaga urgente vai para todos por perto'] },
  { icon: 'door', who: 'Locadores', head: 'Salas paradas viram renda', points: ['Alugue por turno, dia ou período', 'Quem tem interesse aparece primeiro', 'Contato liberado só depois do match'] },
];

export function Audiences() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => setI((x) => (x + 1) % AUDIENCES.length), 4500);
    return () => clearTimeout(t);
  }, [i, paused]);
  const a = AUDIENCES[i];
  return (
    <div className="aud card">
      <div className="aud-tabs">
        {AUDIENCES.map((x, k) => (
          <button key={x.who} className={k === i ? 'on' : ''} onClick={() => { setI(k); setPaused(true); }}>
            <Icon name={x.icon} size={16} /> {x.who}
            {k === i && !paused && <span className="aud-bar" key={i} />}
          </button>
        ))}
      </div>
      <div className="aud-body" key={i}>
        <h3>{a.head}</h3>
        {a.points.map((p, k) => (
          <div key={p} className="aud-pt" style={{ animationDelay: `${120 + k * 110}ms` }}>
            <span className="aud-check"><Icon name="check" size={14} stroke={2.6} /></span>{p}
          </div>
        ))}
      </div>
    </div>
  );
}
