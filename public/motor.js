// Motor de precios, histórico y detección de ofertas. Sin dependencias: corre en navegador y en Node.
import { POR_CODIGO, AEROPUERTOS } from './aeropuertos.js';

// ---------- utilidades ----------
export const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const ruido = (s) => (hash(s) % 100000) / 100000; // 0..1 determinista
export const aFecha = (s) => new Date(s + 'T12:00:00Z');
export const fmt = (d) => d.toISOString().slice(0, 10);
export const sumaDias = (s, n) => { const d = aFecha(s); d.setUTCDate(d.getUTCDate() + n); return fmt(d); };
export const difDias = (a, b) => Math.round((aFecha(b) - aFecha(a)) / 864e5);
export const hoyISO = () => fmt(new Date(Date.now() - 5 * 3600e3)); // hora de Lima (UTC-5)

export function distanciaKm(a, b) {
  const R = 6371, rad = (x) => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const claseRuta = (o, d) => (POR_CODIGO[o].pais === 'Perú' && POR_CODIGO[d].pais === 'Perú') ? 'domestico' : 'regional';

// Pascua (algoritmo de Meeus/Jones/Butcher)
export function pascua(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

// ---------- estacionalidad ----------
const MES = [1.10, 1.0, 0.9, 1.0, 0.85, 0.9, 1.2, 1.05, 0.85, 0.88, 0.9, 1.15];
const SEMANA = [1.12, 0.98, 0.93, 0.92, 0.98, 1.10, 0.95]; // dom..sáb
export function factorFeriado(fecha) {
  const y = +fecha.slice(0, 4), md = fecha.slice(5);
  let f = 1, motivo = null;
  const sube = (v, m) => { if (v > f) { f = v; motivo = m; } };
  const p = pascua(y), dp = difDias(p, fecha);
  if (dp >= -4 && dp <= 1) sube(1.30, 'Semana Santa');
  if (md >= '07-26' && md <= '08-01') sube(1.35, 'Fiestas Patrias');
  if (md >= '12-20' || md <= '01-03') sube(1.40, 'Navidad / Año Nuevo');
  if (md >= '10-30' && md <= '11-02') sube(1.15, 'Todos los Santos');
  if (md >= '06-27' && md <= '06-30') sube(1.10, 'San Pedro y San Pablo');
  if (md >= '12-06' && md <= '12-09') sube(1.10, 'Inmaculada');
  if (md >= '08-28' && md <= '08-31') sube(1.08, 'Santa Rosa de Lima');
  if (md >= '10-06' && md <= '10-08') sube(1.08, 'Combate de Angamos');
  return { f, motivo };
}
export const motivoFecha = (fecha) => factorFeriado(fecha).motivo;

function factorAnticipacion(clase, dias) {
  if (clase === 'domestico') {
    if (dias < 3) return 1.55; if (dias < 7) return 1.35; if (dias < 14) return 1.2; if (dias < 21) return 1.08; if (dias <= 60) return 1.0; if (dias <= 90) return 1.03; return 1.07;
  }
  if (dias < 7) return 1.6; if (dias < 14) return 1.4; if (dias < 21) return 1.25; if (dias < 30) return 1.12; if (dias <= 120) return 1.0; if (dias <= 150) return 1.04; return 1.08;
}

// Tarifa base (USD, solo ida, la más barata típica) sin ruido diario. SIMULADA, no es precio de mercado.
export function tarifaBase(o, d) {
  const A = POR_CODIGO[o], B = POR_CODIGO[d], km = distanciaKm(A, B), clase = claseRuta(o, d);
  let base;
  if (clase === 'domestico') {
    base = 38 + 0.075 * km;
    if (o !== 'LIM' && d !== 'LIM') base *= 1.15; // interior-interior: poca frecuencia
  } else {
    base = 50 + 0.055 * Math.min(km, 3500) + 0.03 * Math.max(0, km - 3500);
  }
  const mercado = (B.factor + A.factor) / 2;
  const aRuta = 0.88 + 0.24 * ruido(`r|${[o, d].sort().join('')}`);
  return base * mercado * aRuta;
}

// Precio "observado" de una salida con cierta anticipación. dia = semilla de observación (cambia cada día).
export function precioModelo(o, d, fecha, { anticipacion = 40, semilla = '' } = {}) {
  const clase = claseRuta(o, d);
  const dow = aFecha(fecha).getUTCDay(), mes = +fecha.slice(5, 7) - 1;
  const { f: fer } = factorFeriado(fecha);
  const mensual = clase === 'domestico' ? MES[mes] : 1 + (MES[mes] - 1) * 0.7;
  const n1 = (ruido(`n|${o}${d}|${fecha}|${semilla}`) - 0.5) * 0.28;   // ruido diario
  const n2 = (ruido(`m|${o}${d}|${fecha.slice(0, 7)}`) - 0.5) * 0.14;  // humor del mes
  const p = tarifaBase(o, d) * mensual * fer * SEMANA[dow] * factorAnticipacion(clase, anticipacion) * (1 + n1 + n2);
  return Math.max(19, Math.round(p));
}

// Histórico estimado: salidas de los últimos `meses` meses, con la anticipación típica de compra.
const memoHist = new Map();
export function historicoEstimado(o, d, hoy, meses = 24) {
  const mk = `${o}${d}${hoy}${meses}`; if (memoHist.has(mk)) return memoHist.get(mk);
  const out = [], ini = sumaDias(hoy, -Math.round(meses * 30.4));
  for (let f = ini; f < hoy; f = sumaDias(f, 1)) out.push({ fecha: f, precio: precioModelo(o, d, f, { anticipacion: 40, semilla: 'hist' }), fuente: 'estimado' });
  memoHist.set(mk, out); return out;
}

// ---------- estadística ----------
export const cuantil = (arr, q) => { const s = [...arr].sort((a, b) => a - b); if (!s.length) return NaN; const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
const diaDelAnio = (f) => difDias(f.slice(0, 4) + '-01-01', f);
const distAnual = (a, b) => { const x = Math.abs(diaDelAnio(a) - diaDelAnio(b)); return Math.min(x, 365 - x); };

// Compara un precio con el histórico de fechas parecidas (±12 días del año, mismo tipo de día: viernes-domingo o lunes-jueves).
const prep = new WeakMap();
export const MIN_REAL = 40; // observaciones reales comparables mínimas para usar el histórico propio
// historico: [{fecha, precio}]. modoReal: incluye la misma fecha de salida vista otros días y exige MIN_REAL; si no alcanza devuelve null.
export function evaluar(historico, fecha, precio, { real = false } = {}) {
  let P = prep.get(historico);
  if (!P) { P = historico.map(h => ({ h, doy: diaDelAnio(h.fecha), fin: [0, 5, 6].includes(aFecha(h.fecha).getUTCDay()), t: aFecha(h.fecha).getTime() })); prep.set(historico, P); }
  const doy = diaDelAnio(fecha), fin = [0, 5, 6].includes(aFecha(fecha).getUTCDay()), t = aFecha(fecha).getTime();
  let comp = P.filter(x => { const dd = Math.abs(x.doy - doy); return Math.min(dd, 365 - dd) <= 12 && x.fin === fin && (real || Math.abs(x.t - t) > 3 * 864e5); }).map(x => x.h);
  let alcance = real ? 'precios reales vistos' : 'fechas parecidas';
  if (real) { if (comp.length < MIN_REAL) return null; }
  else if (comp.length < 12) { comp = historico; alcance = 'toda la ruta'; }
  const v = comp.map(h => h.precio);
  const mediana = cuantil(v, 0.5);
  const rango = v.filter(x => x <= precio).length / v.length; // percentil
  let veredicto = 'normal';
  if (rango <= 0.10) veredicto = 'chollo'; else if (rango <= 0.25) veredicto = 'barato'; else if (rango > 0.75) veredicto = 'caro';
  return { mediana: Math.round(mediana), p10: Math.round(cuantil(v, 0.1)), p25: Math.round(cuantil(v, 0.25)), percentil: rango, ahorroPct: (mediana - precio) / mediana, veredicto, muestras: v.length, alcance, base: real ? 'real' : 'estimado' };
}

export function resumenHistorico(historico) {
  const v = historico.map(h => h.precio);
  const porMes = Array.from({ length: 12 }, () => []), porDow = Array.from({ length: 7 }, () => []);
  for (const h of historico) { porMes[+h.fecha.slice(5, 7) - 1].push(h.precio); porDow[aFecha(h.fecha).getUTCDay()].push(h.precio); }
  const med = (a) => a.length ? Math.round(cuantil(a, 0.5)) : null;
  return { min: Math.min(...v), max: Math.max(...v), mediana: med(v), porMes: porMes.map(med), porDow: porDow.map(med) };
}

// ---------- cotizaciones ----------
// Cotizaciones actuales para salidas futuras. Si hay precios reales (de un proveedor) se usan; si no, el modelo simulado.
export function cotizar(o, d, hoy, { dias = 330, reales = null } = {}) {
  const out = [];
  for (let i = 1; i <= dias; i++) {
    const fecha = sumaDias(hoy, i);
    const real = reales && reales.get(fecha);
    if (reales && real == null) continue;
    out.push({ fecha, precio: real ?? precioModelo(o, d, fecha, { anticipacion: i, semilla: hoy }), fuente: reales ? 'real' : 'simulado' });
  }
  return out;
}

// histReal (opcional): [{fecha, precio}] de precios realmente observados. Si hay suficientes comparables se usa; si no, el estimado.
export function conVeredicto(cotizaciones, historico, histReal = null) {
  // Calibración: si los precios son reales pero aún no hay histórico real suficiente, el estimado se reescala al nivel real
  // de la ruta (cociente de medianas), conservando solo su forma estacional. Evita «chollos» falsos por un modelo alto.
  const reales = cotizaciones.filter(c => c.fuente === 'real');
  let k = 1;
  if (reales.length >= 5) {
    const med = cuantil(reales.map(c => evaluar(historico, c.fecha, c.precio).mediana), 0.5);
    const k0 = cuantil(reales.map(c => c.precio), 0.5) / med;
    k = Math.min(1.5, Math.max(0.3, k0)); // límites de cordura
  }
  return cotizaciones.map(c => {
    const motivo = motivoFecha(c.fecha);
    if (c.fuente === 'real' && histReal) { const r = evaluar(histReal, c.fecha, c.precio, { real: true }); if (r) return { ...c, ...r, motivo }; }
    if (c.fuente === 'real' && k !== 1) {
      const e = evaluar(historico, c.fecha, c.precio / k);
      const med = Math.round(e.mediana * k);
      return { ...c, ...e, mediana: med, p10: Math.round(e.p10 * k), p25: Math.round(e.p25 * k), ahorroPct: (med - c.precio) / med, base: 'estimado calibrado', motivo };
    }
    return { ...c, ...evaluar(historico, c.fecha, c.precio), motivo };
  });
}

// Mejor combinación ida+vuelta (estadía de `noches`), con descuento de ida y vuelta modelado (-8 %).
export function mejoresViajes(cotIda, cotVuelta, noches, top = 5) {
  const mapV = new Map(cotVuelta.map(c => [c.fecha, c]));
  const out = [];
  for (const i of cotIda) { const v = mapV.get(sumaDias(i.fecha, noches)); if (v) out.push({ ida: i.fecha, vuelta: v.fecha, precio: Math.round((i.precio + v.precio) * 0.92), ahorroPct: (i.ahorroPct + v.ahorroPct) / 2, veredicto: i.veredicto }); }
  return out.sort((a, b) => a.precio - b.precio).slice(0, top);
}

// ---------- alertas ----------
// regla: {id, origen, destino, desde, hasta, maxPrecio?, maxPercentil (0..1, def 0.25), noches (0 = solo ida)}
export function evaluarRegla(regla, hoy, { reales = null, cacheHist = new Map(), histReal = null } = {}) {
  const { origen: o, destino: d } = regla;
  const k = `${o}-${d}`;
  if (!cacheHist.has(k)) cacheHist.set(k, historicoEstimado(o, d, hoy));
  const hist = cacheHist.get(k);
  const cot = conVeredicto(cotizar(o, d, hoy, { reales }), hist, histReal).filter(c => (!regla.desde || c.fecha >= regla.desde) && (!regla.hasta || c.fecha <= regla.hasta));
  const maxP = regla.maxPercentil ?? 0.25;
  return cot.filter(c => c.percentil <= maxP && (regla.maxPrecio == null || c.precio <= regla.maxPrecio)).sort((a, b) => a.precio - b.precio);
}

// Exploración: los destinos más baratos (respecto a su propio histórico) desde un origen, en una ventana de fechas.
export function explorar(origen, hoy, { desde, hasta, zonas = ['interior', 'sudamerica'], realesPorDestino = {}, histRealPorDestino = {}, soloReales = false } = {}) {
  const res = [];
  for (const a of AEROPUERTOS) {
    if (a.codigo === origen || !zonas.includes(a.zona)) continue;
    if (soloReales && !realesPorDestino[a.codigo]) continue;
    const hist = historicoEstimado(origen, a.codigo, hoy);
    const cot = conVeredicto(cotizar(origen, a.codigo, hoy, { reales: realesPorDestino[a.codigo] || null }), hist, histRealPorDestino[a.codigo] || null).filter(c => (!desde || c.fecha >= desde) && (!hasta || c.fecha <= hasta));
    if (!cot.length) continue;
    const mejor = cot.reduce((m, c) => (c.percentil < m.percentil || (c.percentil === m.percentil && c.precio < m.precio)) ? c : m);
    const masBarato = cot.reduce((m, c) => c.precio < m.precio ? c : m);
    res.push({ destino: a.codigo, ciudad: a.ciudad, pais: a.pais, zona: a.zona, mejor, masBarato, nOfertas: cot.filter(c => c.veredicto === 'chollo' || c.veredicto === 'barato').length });
  }
  return res;
}

export const linkGoogleFlights = (o, d, ida, vuelta) => `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${o} to ${d} on ${ida}${vuelta ? ' through ' + vuelta : ''}`)}`;

// Enlaces para ir a comprar. Abren una búsqueda en cada sitio con origen, destino y fechas ya puestos; el precio final lo confirma el sitio.
const yymmdd = (f) => f.slice(2, 4) + f.slice(5, 7) + f.slice(8, 10);
const ddmm = (f) => f.slice(8, 10) + f.slice(5, 7);
export function enlacesCompra(o, d, ida, vuelta = null, pax = 1) {
  return [
    { id: 'aviasales', nombre: 'Aviasales', url: `https://www.aviasales.com/search/${o}${ddmm(ida)}${d}${vuelta ? ddmm(vuelta) + pax : pax}` },
    { id: 'google', nombre: 'Google Flights', url: linkGoogleFlights(o, d, ida, vuelta) },
    { id: 'skyscanner', nombre: 'Skyscanner', url: `https://www.skyscanner.com.pe/transporte/vuelos/${o.toLowerCase()}/${d.toLowerCase()}/${yymmdd(ida)}/${vuelta ? yymmdd(vuelta) + '/' : ''}${pax > 1 ? `?adultsv2=${pax}` : ''}` },
    { id: 'kayak', nombre: 'Kayak', url: `https://www.kayak.com/flights/${o}-${d}/${ida}${vuelta ? '/' + vuelta : ''}${pax > 1 ? `/${pax}adults` : ''}` },
  ];
}
export const AEROLINEAS = { H8: ['SKY Airline', 'https://www.skyairline.com/peru'], LA: ['LATAM', 'https://www.latamairlines.com/pe/es'], H2: ['SKY Airline', 'https://www.skyairline.com/peru'], JA: ['JetSMART', 'https://jetsmart.com/pe/es/'], AV: ['Avianca', 'https://www.avianca.com/pe/es/'], P9: ['Peruvian Airlines', 'https://www.peruvian.pe/'], CM: ['Copa Airlines', 'https://www.copaair.com/es-pe'], AR: ['Aerolíneas Argentinas', 'https://www.aerolineas.com.ar/'], G3: ['GOL', 'https://www.voegol.com.br/'], AD: ['Azul', 'https://www.voeazul.com.br/'], '2Z': ['Viva Air Perú', null], LP: ['LATAM Perú', 'https://www.latamairlines.com/pe/es'], JJ: ['LATAM Brasil', 'https://www.latamairlines.com/br/pt'], '4M': ['LATAM Argentina', 'https://www.latamairlines.com/ar/es'], XL: ['LATAM Ecuador', 'https://www.latamairlines.com/ec/es'], '4C': ['LATAM Colombia', 'https://www.latamairlines.com/co/es'] };

// Enlace a la web de la propia aerolínea. Solo SKY tiene enlace directo a la búsqueda (verificado el 29/11/2026, ida y ida+vuelta);
// las demás llevan a su portada, y el botón lo dice.
export function enlaceAerolinea(codigo, o, d, ida, vuelta = null, pax = 1) {
  const a = AEROLINEAS[codigo]; if (!a) return null;
  if (codigo === 'H2' || codigo === 'H8') {
    return { nombre: 'SKY Airline', url: `https://initial-sale.skyairline.com/es/peru?origin=${o}&destination=${d}&departureDate=${ida}${vuelta ? `&arrivalDate=${vuelta}&flightType=RT` : '&flightType=OW'}&ADT=${pax}`, busqueda: true };
  }
  if (codigo === 'JA') { // verificado 29/11/2026: abre la selección con ruta y fechas (ida y ida+vuelta); los pasajeros se ajustan en su web
    return { nombre: 'JetSMART', url: `https://booking.jetsmart.com/Flight/InternalSelect?c=true&mon=true&cur=USD&culture=es-PE&dd1=${ida}&o1=${o}&d1=${d}&r=${vuelta ? 'true' : 'false'}${vuelta ? `&dd2=${vuelta}` : ''}`, busqueda: true, pasajeros: false };
  }
  if (['LA', 'LP', 'JJ', '4M', 'XL', '4C'].includes(codigo)) {
    const fh = (f) => encodeURIComponent(`${f}T00:00:00.000Z`);
    return { nombre: a[0], url: `https://www.latamairlines.com/pe/es/ofertas-vuelos?outbound=${fh(ida)}&inbound=${vuelta ? fh(vuelta) : 'null'}&redemption=false&sort=PRICE%2Casc&origin=${o}&destination=${d}&adt=${pax}&chd=0&inf=0&trip=${vuelta ? 'RT' : 'OW'}&cabin=Economy`, busqueda: true, noVerificado: true };
  }
  return a[1] ? { nombre: a[0], url: a[1], busqueda: false } : null;
}

// Qué compañía tiene el mejor precio visto. Aviasales guarda UNA sola oferta (la más barata) por fecha, así que esto cuenta
// en cuántas fechas cada compañía es la mejor opción vista; NO es una comparación lado a lado del mismo día.
// aer: {fecha: {codigo: precio}}. Si se pasa `fechas` (Set), solo cuenta esas.
export function resumenCompanias(aer, fechas = null) {
  const por = {}; let total = 0;
  for (const [f, m] of Object.entries(aer || {})) {
    if (fechas && !fechas.has(f)) continue;
    const [cod, precio] = Object.entries(m).reduce((a, b) => b[1] < a[1] ? b : a); total++;
    (por[cod] ||= []).push(precio);
  }
  return Object.entries(por).map(([cod, v]) => ({ cod, fechas: v.length, pct: v.length / total, mediana: Math.round(cuantil(v, 0.5)), min: Math.min(...v) })).sort((a, b) => b.fechas - a.fechas);
}
// De la lista de ida y vuelta reales, las de `noches` noches (o las más cercanas si no hay), ordenadas por precio.
export function idaVueltaPorNoches(lista, noches, top = 8) {
  if (!lista || !lista.length) return { items: [], exacto: false };
  let items = lista.filter(x => x.noches === noches), exacto = true;
  if (!items.length) { const cerca = Math.min(...lista.map(x => Math.abs(x.noches - noches))); items = lista.filter(x => Math.abs(x.noches - noches) === cerca); exacto = false; }
  return { items: items.sort((a, b) => a.precio - b.precio).slice(0, top), exacto };
}

// ---------- consejo de compra (REGLA orientativa, no es una predicción) ----------
export function consejoCompra(c, hoy, { clase = 'regional', baseReal = false } = {}) {
  const dias = difDias(hoy, c.fecha), umbral = clase === 'domestico' ? 14 : 21;
  const conf = baseReal ? 'media' : 'baja';
  let accion, texto;
  if (c.veredicto === 'chollo') { accion = 'comprar'; texto = 'Está entre el 10 % más barato de lo visto para fechas parecidas.'; }
  else if (c.veredicto === 'barato') { accion = 'comprar'; texto = 'Está bajo lo habitual para esta ruta y época.'; }
  else if (dias <= umbral) { accion = 'comprar'; texto = `Faltan ${dias} día(s): en general los precios suben cuando falta poco, no conviene esperar.`; }
  else if (c.veredicto === 'caro') { accion = dias > 60 ? 'esperar' : 'cambiar'; texto = dias > 60 ? 'Está caro y falta tiempo: pon una alerta y espera una baja.' : 'Está caro: si puedes, mira fechas cercanas más baratas.'; }
  else { accion = dias > 45 ? 'vigilar' : 'comprar'; texto = dias > 45 ? 'Precio normal con tiempo de sobra: crea una alerta y compra si baja.' : 'Precio normal y falta menos de dos meses: si la fecha te conviene, compra.'; }
  return { accion, texto, confianza: conf, dias };
}

// ---------- feriados del Perú y fines de semana largos ----------
// Calendario habitual de feriados nacionales. Los «puentes» los decreta el Gobierno cada año: verifícalos antes de planear.
export function feriadosPeru(anio) {
  const p = pascua(anio);
  return [[`${anio}-01-01`, 'Año Nuevo'], [sumaDias(p, -3), 'Jueves Santo'], [sumaDias(p, -2), 'Viernes Santo'], [`${anio}-05-01`, 'Día del Trabajo'], [`${anio}-06-07`, 'Batalla de Arica'], [`${anio}-06-29`, 'San Pedro y San Pablo'], [`${anio}-07-23`, 'Día de la Fuerza Aérea'], [`${anio}-07-28`, 'Fiestas Patrias'], [`${anio}-07-29`, 'Fiestas Patrias'], [`${anio}-08-06`, 'Batalla de Junín'], [`${anio}-08-30`, 'Santa Rosa de Lima'], [`${anio}-10-08`, 'Combate de Angamos'], [`${anio}-11-01`, 'Todos los Santos'], [`${anio}-12-08`, 'Inmaculada Concepción'], [`${anio}-12-09`, 'Batalla de Ayacucho'], [`${anio}-12-25`, 'Navidad']].map(([fecha, nombre]) => ({ fecha, nombre }));
}
export function finesLargos(hoy, dias = 220) {
  const fin = sumaDias(hoy, dias), out = [], y = +hoy.slice(0, 4);
  for (const h of [...feriadosPeru(y), ...feriadosPeru(y + 1)]) {
    if (h.fecha < hoy || h.fecha > fin) continue;
    const dow = aFecha(h.fecha).getUTCDay();
    let desde, hasta, tipo;
    if (dow === 5) { desde = sumaDias(h.fecha, -1); hasta = h.fecha; tipo = 'fin de semana largo'; }       // viernes → vie-dom
    else if (dow === 1) { desde = sumaDias(h.fecha, -3); hasta = sumaDias(h.fecha, -2); tipo = 'fin de semana largo'; } // lunes → sáb-lun
    else if (dow === 4) { desde = sumaDias(h.fecha, -1); hasta = h.fecha; tipo = 'posible puente (si dan el viernes)'; }
    else if (dow === 2) { desde = sumaDias(h.fecha, -4); hasta = sumaDias(h.fecha, -3); tipo = 'posible puente (si dan el lunes)'; }
    else continue;
    out.push({ ...h, dow, tipo, desde, hasta });
  }
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha));
}
