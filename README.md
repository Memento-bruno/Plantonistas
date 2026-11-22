# Plantonistas

Marketplace que conecta profissionais de saúde a clínicas que precisam de plantonista e a donos de salas para alugar. Match por interesse mútuo (estilo Tinder), busca por proximidade (estilo Uber) e preço com taxa da plataforma.

**Versão de testes:** https://plantonistas.brunofelixf.workers.dev (botão **Demos** na página inicial: clínica, locador de salas ou profissional; senha `demo123`).

## O que tem no MVP

- **Início como painel**: resumo (a receber, matches, plantões e salas no raio), próximo plantão, urgentes com "Aceitar", clínicas procurando plantonista, salas disponíveis e prévia do mapa.
- **Aba Mapa**: profissionais veem plantões e salas com filtro e um painel de aceitar/recusar; espaços veem os profissionais por perto.
- **Privacidade da localização**: a API nunca devolve a posição exata de um profissional para terceiros, só a região (célula de ~3 km) e a distância arredondada.

- **Cadastro dos dois lados**: profissional (profissão, conselho/registro, especialidades, currículo, raio de deslocamento, valor mínimo, dias e turnos) e espaço (clínica, consultório, salas avulsas, pronto atendimento, hospital; estrutura, especialidades que atende e que busca).
- **Localização** pelo GPS do navegador ou tocando no mapa. A cidade não é fixa: a busca usa a distância real.
- **Publicação de vagas**: plantão (a clínica paga) e sala para aluguel (o profissional paga), com data, horário, pacientes agendados e valor.
- **Preço em três pontas**: valor da clínica (V), taxa da plataforma (T, ajustável no painel, padrão 15%) e líquido do profissional (L = V − V×T). O plantão só aparece no feed do profissional se L ≥ mínimo dele; os demais podem ser vistos para mandar **contraproposta**.
- **Descoberta em cartões**: o profissional vê vagas dentro do raio (urgentes e as que já se interessaram por ele primeiro); o espaço vê profissionais compatíveis do mais próximo para o mais distante (quem curtiu a vaga aparece primeiro). Também há visão em mapa e lista.
- **Match**: só com interesse dos dois lados. Aí liberam chat, telefone, e-mail e endereço exato.
- **Atalho "Uber"**: vaga urgente, o primeiro profissional que aceitar leva e o plantão já fica confirmado.
- **Fechamento**: o espaço confirma, o valor fica travado, as outras candidaturas da vaga são encerradas. Depois, avaliação de 1 a 5 estrelas dos dois lados.
- **Painel administrativo**: aprovar cadastros (verificação manual do registro), ajustar a taxa, ver vagas, volume e receita, mover a demo para perto de você e recriar os dados de demonstração.
- **PWA**: instalável no celular pelo navegador ("Adicionar à tela inicial").

Ainda não tem: pagamento real (split/PIX), notificações push, verificação automática de registro e upload de fotos/PDF.

## Stack

- Front: React + Vite (`src/`), Leaflet com mapas OpenStreetMap/CARTO, fonte Inter e ícones SVG próprios (`src/icons.jsx`).
- API: Hono num Cloudflare Worker (`worker/`).
- Banco: SQLite dentro de um Durable Object (`worker/schema.js`). Os dados de demonstração são criados automaticamente no primeiro acesso (`worker/seed.js`).
- O build embute o front no Worker (`scripts/embed-assets.mjs`), então o deploy é um único script.

## Rodar localmente

```bash
npm install
npm run build        # gera dist/ e worker/assets.gen.js
npx wrangler dev     # http://localhost:8787
```

Para desenvolver o front com recarregamento: deixe o `wrangler dev` rodando e, em outro terminal, `npm run dev` (o Vite faz proxy de `/api` para a porta 8787).

## Publicar

```bash
npm run deploy
```
