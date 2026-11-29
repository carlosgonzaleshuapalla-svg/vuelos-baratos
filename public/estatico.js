// Modo estático (GitHub Pages): sin servidor. Lee los archivos que genera recolectar.mjs y guarda los ajustes en este navegador.
const POR_DEFECTO = { moneda: 'USD', tc: 3.45, tcAuto: true, ntfyTopic: '', intervaloHoras: 8, origen: 'LIM' };
const cacheRutas = new Map();
let metaCache = null;

async function meta() {
  if (metaCache) return metaCache;
  try { const r = await fetch('datos/meta.json', { cache: 'no-cache' }); metaCache = r.ok ? await r.json() : { rutas: {}, origenes: [] }; } catch { metaCache = { rutas: {}, origenes: [] }; }
  return metaCache;
}
async function ruta(k) {
  if (cacheRutas.has(k)) return cacheRutas.get(k);
  let v = null;
  try { const r = await fetch(`datos/rutas/${k}.json`, { cache: 'no-cache' }); if (r.ok) v = await r.json(); } catch { /* sin datos */ }
  cacheRutas.set(k, v); return v;
}
const leerLocal = () => { try { return JSON.parse(localStorage.getItem('vb-estado') || '{}'); } catch { return {}; } };

export async function estadoEstatico() {
  const l = leerLocal(), m = await meta();
  return { ajustes: { ...POR_DEFECTO, ...(l.ajustes || {}) }, reglas: [], avisos: [], enviados: {}, ultimaRevision: m.actualizado || null, proveedor: m.actualizado ? 'travelpayouts' : 'demo', estatico: true, origenes: m.origenes || [] };
}

export async function apiEstatica(url, opc = {}) {
  const u = new URL(url, location.origin), q = u.searchParams, p = u.pathname;
  if (p === '/api/estado') {
    if (opc.method === 'PUT') { const n = JSON.parse(opc.body); localStorage.setItem('vb-estado', JSON.stringify({ ajustes: n.ajustes })); return { ok: true }; }
    return estadoEstatico();
  }
  if (p === '/api/tc') {
    try { const r = await fetch('https://open.er-api.com/v6/latest/USD'); const j = await r.json(); return j?.rates?.PEN > 1 ? { pen: Math.round(j.rates.PEN * 1000) / 1000, actualizado: j.time_last_update_utc } : { pen: null }; } catch { return { pen: null }; }
  }
  if (p === '/api/historial-estado') { const m = await meta(); return Object.entries(m.rutas || {}).map(([k, v]) => ({ ruta: k, ...v })).sort((a, b) => b.dias - a.dias || a.ruta.localeCompare(b.ruta)); }
  if (p === '/api/reales') {
    const o = q.get('o'), d = q.get('d'), m = await meta(), prov = m.actualizado ? 'travelpayouts' : 'demo';
    const v = (`${o}-${d}` in (m.rutas || {})) ? await ruta(`${o}-${d}`) : null; // no pide archivos que no existen
    if (!v) return { proveedor: prov, precios: prov === 'demo' ? null : {}, historial: [], diasObservados: 0, detalles: {}, directos: {}, aerolineas: {} };
    const historial = []; for (const [f, obs] of Object.entries(v.h || {})) for (const [, precio] of obs) historial.push([f, precio]);
    return { proveedor: prov, precios: v.precios, detalles: v.detalles, directos: v.directos, aerolineas: v.aerolineas, historial, diasObservados: v.dias || 0 };
  }
  if (p === '/api/idavuelta') { const m = await meta(), k = `${q.get('o')}-${q.get('d')}`, v = (k in (m.rutas || {})) ? await ruta(k) : null; return { proveedor: 'travelpayouts', lista: v?.idaVuelta || [] }; }
  if (p === '/api/evolucion') {
    const v = await ruta(`${q.get('o')}-${q.get('d')}`), f = q.get('fecha'); if (!v) return { serie: [] };
    const serie = [...(v.h?.[f] || [])]; if (v.precios?.[f] != null) serie.push([v.act, v.precios[f]]);
    return { serie: serie.sort((a, b) => a[0].localeCompare(b[0])) };
  }
  if (p === '/api/revisar') return { nuevos: [] };
  if (p === '/api/probar-aviso') return { ok: false, motivo: 'Los avisos no existen en la versión pública' };
  return { error: 'no disponible' };
}
