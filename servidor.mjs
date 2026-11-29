// Servidor local: sirve la web, guarda el estado en data/estado.json y vigila las alertas cada N horas.
// Uso: node servidor.mjs   (puerto 4780; PORT=... para cambiar)
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AEROPUERTOS } from './public/aeropuertos.js';
import { evaluarRegla, hoyISO, linkGoogleFlights, historicoEstimado, cotizar, conVeredicto } from './public/motor.js';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const DATOS = process.env.DATA_DIR || path.join(RAIZ, 'data');
const PUB = path.join(RAIZ, 'public'), ARCH = path.join(DATOS, 'estado.json'), HIST = path.join(DATOS, 'historial.json');
const PORT = +process.env.PORT || 4780, HOST = process.env.HOST || '127.0.0.1';
const CLAVE = process.env.APP_PASSWORD || '';
const TOKEN = process.env.TRAVELPAYOUTS_TOKEN || '';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml' };

const porDefecto = () => ({ ajustes: { moneda: 'USD', tc: 3.45, tcAuto: true, ntfyTopic: '', intervaloHoras: 8, origen: 'LIM' }, reglas: [], avisos: [], enviados: {}, ultimaRevision: null });
export function leerEstado() { try { return { ...porDefecto(), ...JSON.parse(fs.readFileSync(ARCH, 'utf8')) }; } catch { return porDefecto(); } }
function guardarEstado(e) { fs.mkdirSync(path.dirname(ARCH), { recursive: true }); fs.writeFileSync(ARCH + '.tmp', JSON.stringify(e, null, 1)); fs.renameSync(ARCH + '.tmp', ARCH); }

const normalizar = (x) => ({ precio: x.price, aerolinea: x.airline || null, vuelo: x.flight_number || null, salida: x.departure_at || null, regreso: x.return_at || null, escalas: x.transfers ?? null, escalasVuelta: x.return_transfers ?? null, duracion: x.duration_to ?? x.duration ?? null, duracionVuelta: x.duration_back ?? null, link: typeof x.link === 'string' && x.link.startsWith('/') ? 'https://www.aviasales.com' + x.link : null });

// Ida y vuelta REALES en caché (con su estadía): una consulta por mes de salida, sin fijar la vuelta.
const cacheRT = new Map();
export async function idaVueltaReales(o, d) {
  if (!TOKEN) return null;
  const k = `${o}-${d}`, c = cacheRT.get(k);
  if (c && Date.now() - c.t < 6 * 3600e3) return c.lista;
  const hoy = hoyISO(), lista = [];
  for (let i = 0; i < 12; i++) {
    const dt = new Date(hoy + 'T12:00:00Z'); dt.setUTCMonth(dt.getUTCMonth() + i, 1);
    const url = `https://api.travelpayouts.com/aviasales/v3/prices_for_dates?origin=${o}&destination=${d}&departure_at=${dt.toISOString().slice(0, 7)}&one_way=false&unique=false&sorting=price&limit=1000&currency=usd&token=${TOKEN}`;
    {
      const j = await pedirJSON(url); if (!j) continue;
      for (const x of j.data || []) {
        if (!x.return_at) continue; const n = normalizar(x), ida = String(x.departure_at).slice(0, 10), vuelta = String(x.return_at).slice(0, 10);
        lista.push({ ida, vuelta, noches: Math.round((new Date(vuelta) - new Date(ida)) / 864e5), ...n });
      }
    }
  }
  cacheRT.set(k, { t: Date.now(), lista });
  return lista;
}

// ---------- histórico real: una foto diaria por ruta {"LIM-CUZ": {"2026-11-29": {"2026-11-30": 65, ...}}} ----------
let historial = null;
function cargarHistorial() { if (!historial) { try { historial = JSON.parse(fs.readFileSync(HIST, 'utf8')); } catch { historial = {}; } } return historial; }
function guardarHistorial() { fs.mkdirSync(path.dirname(HIST), { recursive: true }); fs.writeFileSync(HIST + '.tmp', JSON.stringify(historial)); fs.renameSync(HIST + '.tmp', HIST); }
export function registrarFoto(o, d, mapa, hoy = hoyISO()) {
  if (!mapa || !Object.keys(mapa).length) return;
  const h = cargarHistorial(), k = `${o}-${d}`; h[k] ||= {}; h[k][hoy] = mapa;
  const dias = Object.keys(h[k]).sort(); for (const x of dias.slice(0, Math.max(0, dias.length - 800))) delete h[k][x]; // conserva ~2 años
  guardarHistorial();
}
// Precios vistos en días ANTERIORES a hoy, como [{fecha, precio}] (fecha = día de salida)
export function historialReal(o, d, hoy = hoyISO()) {
  const r = cargarHistorial()[`${o}-${d}`] || {}, out = []; let dias = 0;
  for (const [visto, mapa] of Object.entries(r)) { if (visto >= hoy) continue; dias++; for (const [f, p] of Object.entries(mapa)) out.push({ fecha: f, precio: p }); }
  return { obs: out, dias };
}

// Cómo ha cambiado el precio de una fecha de salida en las fotos diarias guardadas: [[díaVisto, precio], ...]
export function evolucionFecha(o, d, fecha) {
  const r = cargarHistorial()[`${o}-${d}`] || {}, out = [];
  for (const visto of Object.keys(r).sort()) if (r[visto][fecha] != null) out.push([visto, r[visto][fecha]]);
  return out;
}

// Pide una URL a Travelpayouts con reintentos (429 / 5xx / red) y cuenta los fallos para poder avisar si faltan datos.
export const estadisticasPeticiones = { ok: 0, reintentos: 0, fallos: 0, codigos: {} };
async function pedirJSON(url) {
  for (let intento = 0; intento < 4; intento++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (r.ok) { estadisticasPeticiones.ok++; return await r.json(); }
      estadisticasPeticiones.codigos[r.status] = (estadisticasPeticiones.codigos[r.status] || 0) + 1;
      if (r.status !== 429 && r.status < 500) break;          // error definitivo (p. ej. 400/403): no reintentar
    } catch { estadisticasPeticiones.codigos.red = (estadisticasPeticiones.codigos.red || 0) + 1; }
    estadisticasPeticiones.reintentos++;
    await new Promise(r => setTimeout(r, 1500 * 2 ** intento)); // 1,5 s, 3 s, 6 s, 12 s
  }
  estadisticasPeticiones.fallos++;
  return null;
}

// ---------- proveedor de precios reales (Travelpayouts / Aviasales, caché de búsquedas) ----------
const cacheReales = new Map(); // "O-D" -> {t, mapa}
export async function preciosReales(o, d, { registrar = true } = {}) {
  if (!TOKEN) return null;
  const k = `${o}-${d}`, c = cacheReales.get(k);
  if (c && Date.now() - c.t < 6 * 3600e3) return c.mapa;
  const mapa = {}, det = {}, dir = {}, aer = {}, hoy = hoyISO();
  for (let i = 0; i < 12; i++) {
    const dt = new Date(hoy + 'T12:00:00Z'); dt.setUTCMonth(dt.getUTCMonth() + i, 1);
    const mes = dt.toISOString().slice(0, 7);
    const url = `https://api.travelpayouts.com/aviasales/v3/prices_for_dates?origin=${o}&destination=${d}&departure_at=${mes}&one_way=true&unique=false&sorting=price&limit=1000&currency=usd&token=${TOKEN}`;
    {
      const j = await pedirJSON(url); if (!j) continue;
      for (const x of j.data || []) {
        const f = String(x.departure_at).slice(0, 10), n = normalizar(x);
        if (!mapa[f] || x.price < mapa[f]) { mapa[f] = x.price; det[f] = n; }
        if (x.transfers === 0 && (!dir[f] || x.price < dir[f])) dir[f] = x.price;                 // más barata DIRECTA del día
        if (x.airline) { aer[f] ||= {}; if (!aer[f][x.airline] || x.price < aer[f][x.airline]) aer[f][x.airline] = x.price; } // más barata por compañía
      }
    }
  }
  cacheReales.set(k, { t: Date.now(), mapa, det, dir, aer });
  if (registrar) registrarFoto(o, d, mapa);
  return mapa;
}

// ---------- tipo de cambio aproximado (API pública gratuita, sin datos tuyos) ----------
let tcCache = null;
export async function tipoCambio() {
  if (tcCache && Date.now() - tcCache.t < 12 * 3600e3) return tcCache;
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(8000) });
    const j = await r.json(); const pen = j?.rates?.PEN;
    if (pen > 1) tcCache = { t: Date.now(), pen: Math.round(pen * 1000) / 1000, actualizado: j.time_last_update_utc || null };
  } catch { /* sin red: se usa el manual */ }
  return tcCache;
}

// Todo lo de una ruta (precio mínimo por fecha, detalle, directos y mejor precio por compañía) tal como lo guardó preciosReales.
export const rutaCompleta = (o, d) => cacheReales.get(`${o}-${d}`) || null;

// ---------- avisos ----------
async function enviarNtfy(topic, titulo, mensaje, click) {
  if (!topic) return false;
  try {
    const r = await fetch('https://ntfy.sh/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic, title: titulo, message: mensaje, click, tags: ['airplane'], priority: 4 }) });
    return r.ok;
  } catch { return false; }
}

export async function revisar({ enviar = true } = {}) {
  const e = leerEstado(), hoy = hoyISO(), cache = new Map(), nuevos = [];
  for (const regla of e.reglas.filter(r => r.activa !== false)) {
    const mapa = await preciosReales(regla.origen, regla.destino);
    const reales = mapa ? new Map(Object.entries(mapa)) : null;
    const hr = historialReal(regla.origen, regla.destino, hoy);
    for (const c of evaluarRegla(regla, hoy, { reales, cacheHist: cache, histReal: hr.obs }).slice(0, 3)) {
      const clave = `${regla.id}|${c.fecha}|${Math.round(c.precio / 10)}`; // avisa de nuevo solo si el precio baja ~US$10
      if (e.enviados[clave]) continue;
      const usd = c.precio, tc = (await tipoCambio())?.pen || e.ajustes.tc, mon = e.ajustes.moneda === 'PEN' ? `S/ ${Math.round(usd * tc)} (US$ ${usd})` : `US$ ${usd} (≈ S/ ${Math.round(usd * tc)})`;
      const titulo = `${c.veredicto === 'chollo' ? '🔥 Chollo' : '✈️ Barato'}: ${regla.origen}→${regla.destino} ${c.fecha}`;
      const msg = `${mon} (${Math.round(c.ahorroPct * 100)} % bajo lo habitual, mediana US$ ${c.mediana}). ${c.fuente === 'simulado' ? 'DATO SIMULADO (modo demo).' : `Precio visto en búsquedas recientes; comparado con ${c.base === 'real' ? 'precios reales que ya guardaste' : 'un histórico ESTIMADO'}. Confirma al reservar.`}`;
      const link = linkGoogleFlights(regla.origen, regla.destino, c.fecha);
      const ok = enviar ? await enviarNtfy(e.ajustes.ntfyTopic, titulo, msg, link) : false;
      e.enviados[clave] = true;
      const aviso = { cuando: new Date().toISOString(), regla: regla.id, titulo, mensaje: msg, link, ntfy: ok };
      e.avisos.unshift(aviso); nuevos.push(aviso);
    }
  }
  e.avisos = e.avisos.slice(0, 200);
  e.ultimaRevision = new Date().toISOString();
  // limpia claves de fechas pasadas
  for (const k of Object.keys(e.enviados)) if (k.split('|')[1] < hoy) delete e.enviados[k];
  guardarEstado(e);
  return nuevos;
}

// ---------- acceso con contraseña (obligatorio si el servidor es visible desde internet) ----------
const sha = (x) => crypto.createHash('sha256').update(String(x)).digest();
export function autorizado(cabecera, clave) {
  if (!clave) return true;
  if (!cabecera || !cabecera.startsWith('Basic ')) return false;
  const dec = Buffer.from(cabecera.slice(6), 'base64').toString(), p = dec.slice(dec.indexOf(':') + 1);
  return crypto.timingSafeEqual(sha(p), sha(clave));
}
const fallos = new Map(); // ip -> [instantes]; 10 fallos en 10 min = bloqueo
const ipDe = (req) => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
export function registrarFallo(ip, ahora = Date.now()) { const v = fallos.get(ip) || []; v.push(ahora); fallos.set(ip, v); }
export function bloqueada(ip, ahora = Date.now()) { const v = (fallos.get(ip) || []).filter(t => ahora - t < 600e3); fallos.set(ip, v); return v.length >= 10; }
// Un sitio ajeno no debe poder disparar acciones con tu sesión: si llega Origin, debe ser este mismo sitio.
export function mismoOrigen(req) { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch { return false; } }

// ---------- HTTP ----------
const leerCuerpo = (req) => new Promise((ok) => { let b = ''; req.on('data', c => { b += c; if (b.length > 2e6) req.destroy(); }); req.on('end', () => ok(b)); });
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };

export const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin'); res.setHeader('X-Frame-Options', 'DENY');
  if (url.pathname === '/salud') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
  if (CLAVE) {
    const ip = ipDe(req);
    if (bloqueada(ip)) { res.writeHead(429, { 'Retry-After': '600' }); return res.end('Demasiados intentos. Espera 10 minutos.'); }
    if (!autorizado(req.headers.authorization, CLAVE)) { registrarFallo(ip); res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Vuelos Baratos", charset="UTF-8"' }); return res.end('Se necesita la contraseña.'); }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD' && !mismoOrigen(req)) { res.writeHead(403); return res.end('Origen no permitido'); }
  try {
    if (url.pathname === '/api/estado' && req.method === 'GET') return json(res, 200, { ...leerEstado(), proveedor: TOKEN ? 'travelpayouts' : 'demo' });
    if (url.pathname === '/api/estado' && req.method === 'PUT') {
      const nuevo = JSON.parse(await leerCuerpo(req)), actual = leerEstado();
      guardarEstado({ ...actual, ajustes: nuevo.ajustes ?? actual.ajustes, reglas: nuevo.reglas ?? actual.reglas });
      return json(res, 200, { ok: true });
    }
    if (url.pathname === '/api/tc') { const t = await tipoCambio(); return json(res, 200, t ? { pen: t.pen, actualizado: t.actualizado } : { pen: null }); }
    if (url.pathname === '/api/reales') {
      const o = (url.searchParams.get('o') || '').toUpperCase(), d = (url.searchParams.get('d') || '').toUpperCase();
      if (!/^[A-Z]{3}$/.test(o) || !/^[A-Z]{3}$/.test(d)) return json(res, 400, { error: 'códigos inválidos' });
      const precios = await preciosReales(o, d), hr = historialReal(o, d);
      const ce = cacheReales.get(`${o}-${d}`), conDetalle = url.searchParams.get('detalle');
      return json(res, 200, { proveedor: TOKEN ? 'travelpayouts' : 'demo', precios, detalles: conDetalle ? (ce?.det || {}) : undefined, directos: conDetalle ? (ce?.dir || {}) : undefined, aerolineas: conDetalle ? (ce?.aer || {}) : undefined, historial: hr.obs.map(x => [x.fecha, x.precio]), diasObservados: hr.dias });
    }
    if (url.pathname === '/api/historial-estado') {
      const h = cargarHistorial();
      return json(res, 200, Object.entries(h).map(([ruta, v]) => { const d = Object.keys(v).sort(); return { ruta, dias: d.length, desde: d[0], hasta: d[d.length - 1] }; }).sort((a, b) => b.dias - a.dias || a.ruta.localeCompare(b.ruta)));
    }
    if (url.pathname === '/api/evolucion') {
      const o = (url.searchParams.get('o') || '').toUpperCase(), d = (url.searchParams.get('d') || '').toUpperCase(), f = url.searchParams.get('fecha') || '';
      if (!/^[A-Z]{3}$/.test(o) || !/^[A-Z]{3}$/.test(d) || !/^\d{4}-\d{2}-\d{2}$/.test(f)) return json(res, 400, { error: 'parámetros inválidos' });
      return json(res, 200, { serie: evolucionFecha(o, d, f) });
    }
    if (url.pathname === '/api/idavuelta') {
      const o = (url.searchParams.get('o') || '').toUpperCase(), d = (url.searchParams.get('d') || '').toUpperCase();
      if (!/^[A-Z]{3}$/.test(o) || !/^[A-Z]{3}$/.test(d)) return json(res, 400, { error: 'códigos inválidos' });
      return json(res, 200, { proveedor: TOKEN ? 'travelpayouts' : 'demo', lista: await idaVueltaReales(o, d) });
    }
    if (url.pathname === '/api/revisar' && req.method === 'POST') return json(res, 200, { nuevos: await revisar() });
    if (url.pathname === '/api/probar-aviso' && req.method === 'POST') {
      const e = leerEstado();
      const ok = await enviarNtfy(e.ajustes.ntfyTopic, '✈️ Prueba de Vuelos Baratos', 'Si ves esto, los avisos al celular funcionan.', 'http://localhost:' + PORT);
      return json(res, 200, { ok, motivo: e.ajustes.ntfyTopic ? (ok ? '' : 'ntfy.sh no respondió') : 'Falta el tema de ntfy' });
    }
    // estáticos
    let p = url.pathname === '/' ? '/index.html' : url.pathname;
    const f = path.normalize(path.join(PUB, p));
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('No encontrado'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
  } catch (err) { json(res, 500, { error: String(err.message || err) }); }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (HOST !== '127.0.0.1' && HOST !== 'localhost' && !CLAVE) { console.error('Por seguridad no se abre al exterior sin APP_PASSWORD. Define la variable APP_PASSWORD.'); process.exit(1); }
  servidor.listen(PORT, HOST, () => {
    console.log(`Vuelos Baratos en http://${HOST}:${PORT}${CLAVE ? ' (con contraseña)' : ''}  (${TOKEN ? 'precios reales: Travelpayouts' : 'MODO DEMO: precios simulados'})`);
  });
  const ciclo = async () => {
    const h = leerEstado().ajustes.intervaloHoras || 8, ult = leerEstado().ultimaRevision;
    if (!ult || Date.now() - new Date(ult) > h * 3600e3) { const n = await revisar(); if (n.length) console.log(`${n.length} aviso(s) nuevo(s)`); }
  };
  // Recolección diaria: rutas con alerta + todos los destinos del origen elegido. Una foto por ruta y día.
  const intentados = new Set();
  const recolectar = async () => {
    if (!TOKEN) return;
    const e = leerEstado(), hoy = hoyISO(), rutas = new Set(e.reglas.map(r => `${r.origen}-${r.destino}`));
    for (const a of AEROPUERTOS) if (a.codigo !== e.ajustes.origen && a.zona !== 'lima') rutas.add(`${e.ajustes.origen}-${a.codigo}`);
    let n = 0;
    for (const k of rutas) { const [o, d] = k.split('-'); if (cargarHistorial()[k]?.[hoy] || intentados.has(k + hoy)) continue; intentados.add(k + hoy); cacheReales.delete(k); await preciosReales(o, d); n++; await new Promise(r => setTimeout(r, 500)); }
    if (n) console.log(`Histórico real: ${n} ruta(s) guardadas hoy`);
  };
  setTimeout(async () => { await ciclo(); await recolectar(); }, 3000); setInterval(async () => { await ciclo(); await recolectar(); }, 15 * 60e3);
}
