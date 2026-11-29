// Recolector para la versión estática (GitHub Actions). Pide los precios a Travelpayouts y escribe:
//   public/datos/meta.json y public/datos/rutas/O-D.json  (lo que lee la web)
//   datos-crudos/O-D.jsonl                                (una línea por día: el histórico real, se guarda en el repo)
// Uso: TRAVELPAYOUTS_TOKEN=... node recolectar.mjs      (SOLO=LIM-CUZ,CUZ-LIM para probar pocas rutas)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

if (!process.env.TRAVELPAYOUTS_TOKEN) { console.error('Falta TRAVELPAYOUTS_TOKEN'); process.exit(1); }
process.env.DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), 'vb-')); // el servidor no se usa aquí; evita escribir en data/
const { preciosReales, idaVueltaReales, rutaCompleta, estadisticasPeticiones } = await import('./servidor.mjs');
const { AEROPUERTOS } = await import('./public/aeropuertos.js');
const { hoyISO, sumaDias, difDias } = await import('./public/motor.js');

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const SALIDA = process.env.OUT_DIR || path.join(RAIZ, 'public', 'datos'), CRUDOS = process.env.RAW_DIR || path.join(RAIZ, 'datos-crudos');
fs.mkdirSync(path.join(SALIDA, 'rutas'), { recursive: true }); fs.mkdirSync(CRUDOS, { recursive: true });
const cfg = JSON.parse(fs.readFileSync(path.join(RAIZ, 'rutas.json'), 'utf8'));
const hoy = hoyISO(), pausa = (ms) => new Promise(r => setTimeout(r, ms));

// rutas a recolectar: origen→destino (con ida y vuelta real) y destino→origen (solo ida, para armar viajes de ida y vuelta)
const trabajos = new Map();
for (const o of cfg.origenes) for (const a of AEROPUERTOS) {
  if (a.codigo === o || a.zona === 'lima') continue;
  trabajos.set(`${o}-${a.codigo}`, { o, d: a.codigo, rt: true }); if (!trabajos.has(`${a.codigo}-${o}`)) trabajos.set(`${a.codigo}-${o}`, { o: a.codigo, d: o, rt: false });
}
const solo = process.env.SOLO ? new Set(process.env.SOLO.split(',')) : null;

// histórico crudo: una línea JSON por día, {"d":"2026-11-30","p":{"2026-12-01":65,...}}
const leerCrudo = (k) => { try { return fs.readFileSync(path.join(CRUDOS, k + '.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { return []; } };
function guardarCrudo(k, dias) { fs.writeFileSync(path.join(CRUDOS, k + '.jsonl'), dias.map(x => JSON.stringify(x)).join('\n') + '\n'); }
// Observaciones por fecha de salida: diarias los últimos 14 días y una por semana hacia atrás (acota el tamaño sin perder estacionalidad)
function vistaHistorial(dias) {
  const h = {};
  for (const { d: visto, p } of dias) {
    const edad = difDias(visto, hoy); if (edad > 400 || (edad > 14 && edad % 7 !== 0)) continue;
    for (const [f, v] of Object.entries(p)) if (f >= hoy) (h[f] ||= []).push([visto, v]);
  }
  return h;
}

const meta = { actualizado: new Date().toISOString(), proveedor: 'travelpayouts', origenes: cfg.origenes, rutas: {} };
let ok = 0, vacias = 0, n = 0;
for (const [k, t] of trabajos) {
  if (solo && !solo.has(k)) continue;
  n++;
  try {
    const mapa = await preciosReales(t.o, t.d, { registrar: false });
    const rc = rutaCompleta(t.o, t.d);
    if (!mapa || !Object.keys(mapa).length) { vacias++; continue; }
    const dias = leerCrudo(k).filter(x => x.d !== hoy); dias.push({ d: hoy, p: mapa }); guardarCrudo(k, dias);
    const vista = { act: hoy, precios: mapa, detalles: rc?.det || {}, directos: rc?.dir || {}, aerolineas: rc?.aer || {}, h: vistaHistorial(dias.filter(x => x.d < hoy)), dias: dias.length - 1 };
    if (t.rt) vista.idaVuelta = (await idaVueltaReales(t.o, t.d)) || [];
    fs.writeFileSync(path.join(SALIDA, 'rutas', k + '.json'), JSON.stringify(vista));
    meta.rutas[k] = { dias: dias.length, desde: dias[0].d, hasta: hoy };
    ok++;
  } catch (e) { console.error('fallo', k, e.message); }
  await pausa(700);
}
// conserva en meta las rutas ya conocidas que no se tocaron en esta pasada (modo SOLO)
try { const previo = JSON.parse(fs.readFileSync(path.join(SALIDA, 'meta.json'), 'utf8')); meta.rutas = { ...previo.rutas, ...meta.rutas }; } catch { /* primera vez */ }
meta.peticiones = { ...estadisticasPeticiones, rutasPedidas: n, rutasConDatos: ok, rutasVacias: vacias };
fs.writeFileSync(path.join(SALIDA, 'meta.json'), JSON.stringify(meta));
console.log(`Listo: ${ok} rutas con datos, ${vacias} sin búsquedas recientes, de ${n}.`);
console.log('Peticiones a Travelpayouts:', JSON.stringify(estadisticasPeticiones), '(códigos = respuestas con error; reintentos automáticos)');
if (!ok) process.exit(2);
