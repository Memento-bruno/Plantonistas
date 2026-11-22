import { DurableObject } from 'cloudflare:workers';
import app from './api.js';
import ASSETS from './assets.gen.js';

// Banco de dados: uma instância de Durable Object com SQLite embutido.
export class Database extends DurableObject {
  async fetch(request) {
    return app.fetch(request, { db: this });
  }
}

const decode = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

function serveAsset(pathname) {
  // Rotas do app (SPA) caem no index.html
  const file = ASSETS[pathname] || ASSETS['/index.html'];
  const isIndex = !ASSETS[pathname] || pathname === '/index.html';
  const cache = pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : isIndex || pathname === '/sw.js' ? 'no-cache' : 'public, max-age=3600';
  return new Response(file.b64 ? decode(file.body) : file.body, { headers: { 'Content-Type': file.type, 'Cache-Control': cache } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const stub = env.DB.get(env.DB.idFromName('main'));
      return stub.fetch(request);
    }
    return serveAsset(url.pathname);
  },
};
