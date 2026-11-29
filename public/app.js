import { apiEstatica, estadoEstatico } from './estatico.js';
import { AEROPUERTOS, POR_CODIGO, ZONAS } from './aeropuertos.js';
import { hoyISO, sumaDias, aFecha, historicoEstimado, cotizar, conVeredicto, resumenHistorico, mejoresViajes, explorar, linkGoogleFlights, enlacesCompra, enlaceAerolinea, AEROLINEAS, resumenCompanias, idaVueltaPorNoches, consejoCompra, finesLargos, claseRuta } from './motor.js';

const $ = (s) => document.querySelector(s);
const HOY = hoyISO();
let estado = null;
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const NOM_VER = { chollo: 'Chollo', barato: 'Barato', normal: 'Normal', caro: 'Caro' };

let TC = 3.45, tcFuente = 'manual';
const mon = (usd) => estado.ajustes.moneda === 'PEN' ? `S/ ${Math.round(usd * TC).toLocaleString('es-PE')}` : `US$ ${Math.round(usd).toLocaleString('en-US')}`;
// la otra moneda, en pequeño: aproximada
const aprox = (usd) => estado.ajustes.moneda === 'PEN' ? `≈ US$ ${Math.round(usd)}` : `≈ S/ ${Math.round(usd * TC).toLocaleString('es-PE')}`;
const monDoble = (usd) => `${mon(usd)} <small class="aprox">${aprox(usd)}</small>`;
const aUSD = (v) => estado.ajustes.moneda === 'PEN' ? v / TC : v;
async function cargarTC() {
  TC = estado.ajustes.tc || 3.45; tcFuente = 'manual';
  if (estado.ajustes.tcAuto !== false) { try { const r = await api('/api/tc'); if (r.pen) { TC = r.pen; tcFuente = 'en vivo'; } } catch { /* manual */ } }
  pintarTC();
}
function pintarTC() {
  $('#tc-resumen').textContent = `US$ 1 ≈ S/ ${TC.toFixed(2)}`; $('#tc-fuente').textContent = tcFuente === 'en vivo' ? 'en vivo' : 'manual';
  $('#tc-manual').value = estado.ajustes.tc; $('#tc-auto').checked = estado.ajustes.tcAuto !== false;
}
const fechaLinda = (f) => { const d = aFecha(f); return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${d.toLocaleDateString('es-PE', { month: 'short', timeZone: 'UTC' })}`; };
const nombre = (c) => `${POR_CODIGO[c].ciudad} (${c})`;
const etq = (v) => `<span class="etq ${v}">${NOM_VER[v]}</span>`;

let ESTATICO = false;
async function api(ruta, opc) { if (ESTATICO) return apiEstatica(ruta, opc); const r = await fetch(ruta, opc); return r.json(); }
// Con servidor (tu Mac o la nube) usa /api; en GitHub Pages no existe y pasa a modo estático, leyendo archivos.
async function cargar() {
  try { const r = await fetch('/api/estado'); if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw new Error('sin servidor'); estado = await r.json(); }
  catch { ESTATICO = true; estado = await estadoEstatico(); document.body.classList.add('estatico'); }
}
async function guardar() { await api('/api/estado', { method: 'PUT', body: JSON.stringify({ ajustes: estado.ajustes, reglas: estado.reglas }) }); }

// ---------- selects ----------
function llenarSelects() {
  const opts = (excluir) => Object.keys(ZONAS).map(z => `<optgroup label="${ZONAS[z]}">${AEROPUERTOS.filter(a => a.zona === z && a.codigo !== excluir).map(a => `<option value="${a.codigo}">${a.ciudad}, ${a.pais} (${a.codigo})</option>`).join('')}</optgroup>`).join('');
  for (const id of ['ex-origen', 'ru-origen', 'al-origen', 'ru-destino', 'al-destino']) $('#' + id).innerHTML = opts();
  for (const id of ['ex-origen', 'ru-origen', 'al-origen']) $('#' + id).value = (estado.estatico && estado.origenes?.[0]) || estado.ajustes.origen || 'LIM';
  for (const id of ['ru-destino', 'al-destino']) $('#' + id).value = 'CUZ';
  $('#ex-desde').value = sumaDias(HOY, 14); $('#ex-hasta').value = sumaDias(HOY, 180);
  $('#al-desde').value = sumaDias(HOY, 14); $('#al-hasta').value = sumaDias(HOY, 180);
}

function banner() {
  const pub = estado.estatico ? `<div class="real">Versión pública: sin alertas ni avisos. ${estado.ultimaRevision ? 'Precios actualizados el ' + new Date(estado.ultimaRevision).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short' }) + '.' : ''}</div>` : '';
  $('#banner').innerHTML = pub + estado.proveedor === 'demo'
    ? `<div class="demo"><b>MODO DEMO:</b> los precios son <b>simulados</b> con un modelo (distancia, temporada, feriados peruanos, día de la semana, anticipación). Sirven para probar la web, <b>no son tarifas reales</b>. Para datos reales mira Ajustes → «De dónde salen los precios».</div>`
    : `<div class="real"><b>Precios reales</b> (búsquedas recientes de Aviasales). El histórico de referencia sigue siendo estimado hasta que acumules observaciones propias.</div>`;
}

// ---------- vistas ----------
function ver(v) {
  document.querySelectorAll('main > section').forEach(s => s.hidden = s.id !== 'v-' + v);
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (v === 'explorar') pintarExplorar(); if (v === 'ruta') pintarRuta(); if (v === 'alertas') pintarAlertas(); if (v === 'ajustes') pintarAjustes();
}

function pintarFeriados(origen, zonas, R) {
  if (!$('#ex-fer').open) return;
  const real = estado.proveedor !== 'demo', lista = finesLargos(HOY).slice(0, 8);
  $('#ex-fer-lista').innerHTML = `<p class="nota">Calendario habitual de feriados nacionales. Los puentes los decreta el Gobierno cada año: verifícalos. Precios de <b>solo ida</b> para salir en la ventana indicada; el regreso se busca aparte.</p>` + lista.map(f => {
    const r = explorar(origen, HOY, { desde: f.desde, hasta: f.hasta, zonas, realesPorDestino: R?.reales || {}, histRealPorDestino: R?.hist || {}, soloReales: real }).sort((a, b) => a.masBarato.precio - b.masBarato.precio).slice(0, 6);
    return `<div class="fer-item"><b>${fechaLinda(f.fecha)} · ${f.nombre}</b> <small class="sub">${f.tipo} · salir entre ${fechaLinda(f.desde)} y ${fechaLinda(f.hasta)}</small><div class="chips">${r.map(x => `<button class="chip" data-d="${x.destino}" data-f="${x.masBarato.fecha}">${x.ciudad} ${mon(x.masBarato.precio)} · ${fechaLinda(x.masBarato.fecha)} ${x.masBarato.veredicto === 'chollo' || x.masBarato.veredicto === 'barato' ? '✓' : ''}</button>`).join('') || '<span class="sub">Sin precios para esas fechas todavía.</span>'}</div></div>`;
  }).join('');
}
const realesEx = {}; // origen -> {reales:{DEST:Map}, hist:{DEST:[{fecha,precio}]}, hechos, total}
async function cargarRealesExplorar(origen) {
  const zonas = $('#ex-zona').value.split(','); const dest = AEROPUERTOS.filter(a => a.codigo !== origen && zonas.includes(a.zona));
  const R = realesEx[origen] ||= { reales: {}, hist: {}, pedidos: new Set(), hechos: 0, total: 0 };
  const pend = dest.filter(a => !R.pedidos.has(a.codigo)); R.total += pend.length; pend.forEach(a => R.pedidos.add(a.codigo));
  const worker = async () => { for (let a; (a = pend.shift());) {
    try { const r = await api(`/api/reales?o=${origen}&d=${a.codigo}`); if (r.precios && Object.keys(r.precios).length) { R.reales[a.codigo] = new Map(Object.entries(r.precios)); R.hist[a.codigo] = (r.historial || []).map(([fecha, precio]) => ({ fecha, precio })); } } catch { /* sigue */ }
    R.hechos++; if (R.hechos % 4 === 0 || R.hechos === R.total) { if (!$('#v-explorar').hidden && $('#ex-origen').value === origen) pintarExplorar(); } } };
  await Promise.all([worker(), worker(), worker()]); pintarExplorar();
}
function pintarExplorar() {
  const origen = $('#ex-origen').value, zonas = $('#ex-zona').value.split(',');
  const real = estado.proveedor !== 'demo', R = real ? realesEx[origen] : null;
  if (real && !R) { cargarRealesExplorar(origen); }
  let r = explorar(origen, HOY, { desde: $('#ex-desde').value, hasta: $('#ex-hasta').value, zonas, realesPorDestino: R?.reales || {}, histRealPorDestino: R?.hist || {}, soloReales: real });
  const pres = +$('#ex-pres').value; $('#ex-pres').nextElementSibling.textContent = estado.ajustes.moneda === 'PEN' ? 'S/' : 'US$';
  if (pres > 0) r = r.filter(x => x.masBarato.precio <= aUSD(pres));
  pintarFeriados(origen, zonas, R);
  $('#ex-estado').textContent = real ? (R && R.hechos < R.total ? `Cargando precios reales… ${R.hechos}/${R.total} destinos (la primera vez tarda 1–3 minutos; luego queda guardado).` : `Mostrando solo destinos con precios reales recientes (${r.length}). Los que no aparecen no tienen búsquedas recientes en Aviasales.`) : '';
  r = $('#ex-orden').value === 'precio' ? r.sort((a, b) => a.masBarato.precio - b.masBarato.precio) : r.sort((a, b) => a.mejor.percentil - b.mejor.percentil || a.mejor.precio - b.mejor.precio);
  $('#ex-lista').innerHTML = r.map(x => {
    const m = x.mejor;
    return `<div class="tarjeta" data-d="${x.destino}"><span class="ciudad">${x.ciudad} <small class="pais">${x.destino} · ${x.pais}</small></span>
      <span class="precio">${monDoble(m.precio)}</span><span>${etq(m.veredicto)} ${Math.round(Math.abs(m.ahorroPct) * 100)} % ${m.ahorroPct >= 0 ? 'bajo' : 'sobre'} lo habitual</span>
      <span class="sub">${fechaLinda(m.fecha)}${m.motivo ? ' · ' + m.motivo : ''} · solo ida · ${m.fuente === 'real' ? 'precio real' : 'simulado'} · ${m.base === 'real' ? 'comparado con histórico real' : '<b>comparación preliminar</b> (aún sin suficiente histórico real)'}</span>
      <span class="sub">${x.nOfertas} fecha(s) barata(s) en tu rango${x.masBarato.fecha !== m.fecha ? ` · lo más bajo: ${mon(x.masBarato.precio)} el ${fechaLinda(x.masBarato.fecha)}` : ''}</span></div>`;
  }).join('') || '<p>Sin resultados en ese rango.</p>';
}

let rutaDatos = null, pendienteAbrir = null;
let rutaSeq = 0;
async function pintarRuta() {
  const mi = ++rutaSeq;
  const o = $('#ru-origen').value, d = $('#ru-destino').value, noches = +$('#ru-noches').value;
  if (o === d) { $('#ru-resumen').innerHTML = '<p>Elige un origen y un destino distintos.</p>'; return; }
  const [rIda, rVue, rRT] = await Promise.all([api(`/api/reales?o=${o}&d=${d}&detalle=1`), noches ? api(`/api/reales?o=${d}&d=${o}&detalle=1`) : null, noches ? api(`/api/idavuelta?o=${o}&d=${d}`) : null]);
  if (mi !== rutaSeq) return; // llegó una respuesta vieja: ya hay una búsqueda más nueva
  const soloDir = $('#ru-dir').checked && rIda.proveedor !== 'demo';
  const mapa = (r) => { const src = r && (soloDir && r.directos ? r.directos : r.precios); return src ? new Map(Object.entries(src)) : null; };
  const hr = (r) => r && r.historial ? r.historial.map(([fecha, precio]) => ({ fecha, precio })) : null;
  const histIda = historicoEstimado(o, d, HOY), histVue = historicoEstimado(d, o, HOY);
  const ida = conVeredicto(cotizar(o, d, HOY, { dias: 335, reales: mapa(rIda) }), histIda, hr(rIda));
  const vue = noches ? conVeredicto(cotizar(d, o, HOY, { dias: 335 + noches, reales: mapa(rVue) }), histVue, hr(rVue)) : [];
  const nReal = ida.filter(c => c.base === 'real').length, dObs = rIda.diasObservados || 0;
  const baseTxt = rIda.proveedor === 'demo' ? 'Todo simulado (modo demo).' : `Histórico real guardado: ${dObs} día(s). ${nReal ? `${nReal} de ${ida.length} fechas se comparan con precios reales; el resto con el histórico estimado.` : 'Aún pocos datos: todo se compara con el histórico estimado.'}`;
  const rtLista = ((rRT && rRT.lista) || []).filter(x => !soloDir || (x.escalas === 0 && x.escalasVuelta === 0));
  rutaDatos = { o, d, ida, vue, noches, rt: rtLista, detIda: rIda.detalles || {}, detVue: (rVue && rVue.detalles) || {}, real: rIda.proveedor !== 'demo' };
  const res = resumenHistorico(histIda);
  const baratos = ida.filter(c => c.veredicto === 'chollo' || c.veredicto === 'barato').sort((a, b) => a.precio - b.precio).slice(0, 5);
  const mejor = ida.reduce((m, c) => c.precio < m.precio ? c : m, ida[0]);
  const prox = ida.slice(0, 30), medProx = prox.reduce((s, c) => s + c.precio, 0) / (prox.length || 1);
  const viajes = noches ? mejoresViajes(ida, vue, noches) : [];
  let consejo;
  if (!ida.length) consejo = 'No hay precios para esta ruta en el proveedor.';
  else if (baratos.length) consejo = `Hay ${ida.filter(c => c.veredicto === 'chollo' || c.veredicto === 'barato').length} fechas con precio bajo su histórico. La mejor: <b>${fechaLinda(baratos[0].fecha)}</b> a ${mon(baratos[0].precio)}.`;
  else consejo = 'Ahora mismo no hay fechas claramente baratas. Crea una alerta y espera.';
  $('#ru-resumen').innerHTML = `<div class="resumen">
    <div class="caja"><h3>Recomendación</h3><div class="rec">${consejo}</div><p class="sub">${baseTxt}<br>Referencia estimada: mediana ${mon(res.mediana)}, rango ${mon(res.min)}–${mon(res.max)} (solo ida).</p></div>
    <div class="caja"><h3>Fechas más baratas frente a su histórico <small>(clic para comprar)</small></h3><ul>${baratos.map(c => `<li class="fl" data-f="${c.fecha}">${fechaLinda(c.fecha)} · <b>${mon(c.precio)}</b> ${etq(c.veredicto)}${c.motivo ? ' · ' + c.motivo : ''}</li>`).join('') || '<li>Ninguna</li>'}</ul></div>
    ${noches ? cajaIdaVuelta(viajes, rtLista, noches) : ''}
    ${rIda.proveedor !== 'demo' ? cajaCompanias(rIda.aerolineas, ida) : ''}
    <div class="caja"><h3>Lo más barato de todo el año</h3><div class="rec">${mon(mejor.precio)}</div><p class="sub">${fechaLinda(mejor.fecha)} · ${ida.length ? `próximos 30 días promedian ${mon(medProx)}` : ''}</p></div></div>`;
  $('#ru-gf').href = linkGoogleFlights(o, d, (viajes[0] || baratos[0] || mejor || { fecha: sumaDias(HOY, 30) }).fecha || viajes[0].ida, viajes[0]?.vuelta);
  pintarCalendario(ida);
  pintarMeses(res, ida); pintarDow(res);
  if (pendienteAbrir) { const f = pendienteAbrir; pendienteAbrir = null; if (ida.some(c => c.fecha === f)) abrirDetalle(f); }
}

const nomAer = (c) => (AEROLINEAS[c] || [c])[0];
function cajaCompanias(aer, ida) {
  const r = resumenCompanias(aer, new Set(ida.map(c => c.fecha)));
  if (!r.length) return '';
  return `<div class="caja"><h3>¿Qué compañía tiene el mejor precio?</h3><ul>${r.slice(0, 5).map(x => `<li><b>${nomAer(x.cod)}</b>: mejor precio en ${x.fechas} fecha(s) (${Math.round(x.pct * 100)} %) · típico ${mon(x.mediana)} · desde ${mon(x.min)}</li>`).join('')}</ul>
    <p class="sub">Aviasales guarda una sola oferta por fecha (la más barata), así que esto cuenta en cuántas fechas cada compañía tiene el mejor precio visto. No compara compañías el mismo día: para eso usa los botones de compra.</p></div>`;
}
function cajaIdaVuelta(viajes, rt, noches) {
  const { items, exacto } = idaVueltaPorNoches(rt, noches);
  if (items.length) return `<div class="caja"><h3>Ida y vuelta reales (${exacto ? noches + ' noches' : 'no hay de ' + noches + ' noches; las más cercanas'}) <small>(clic para comprar)</small></h3><ul>${items.map(x => `<li class="fl" data-f="${x.ida}" data-v="${x.vuelta}">${fechaLinda(x.ida)} → ${fechaLinda(x.vuelta)} · <b>${mon(x.precio)}</b> · ${nomAer(x.aerolinea)}${x.escalas === 0 && x.escalasVuelta === 0 ? ' · directo' : ''}${exacto ? '' : ` · ${x.noches} noches`}</li>`).join('')}</ul><p class="sub">Precio total de ida y vuelta visto en búsquedas recientes. Solo salen combinaciones que alguien buscó.</p></div>`;
  return `<div class="caja"><h3>Mejor ida y vuelta (${noches} noches) · estimado</h3><ul>${viajes.map(v => `<li class="fl" data-f="${v.ida}">${fechaLinda(v.ida)} → ${fechaLinda(v.vuelta)} · <b>${mon(v.precio)}</b></li>`).join('') || '<li>Sin combinaciones</li>'}</ul><p class="sub">No hay ida y vuelta reales en caché para esta ruta; este total suma los dos tramos con −8 % modelado.</p></div>`;
}

function pintarCalendario(ida) {
  const porF = new Map(ida.map(c => [c.fecha, c])), html = [];
  const ini = aFecha(HOY); ini.setUTCDate(1);
  for (let m = 0; m < 11; m++) {
    const d0 = new Date(ini); d0.setUTCMonth(d0.getUTCMonth() + m);
    const y = d0.getUTCFullYear(), mes = d0.getUTCMonth(), n = new Date(Date.UTC(y, mes + 1, 0)).getUTCDate(), off = d0.getUTCDay();
    let cel = DIAS.map(x => `<b>${x[0].toUpperCase()}</b>`).join('') + '<div class="dia vacio"></div>'.repeat(off);
    for (let dia = 1; dia <= n; dia++) {
      const f = `${y}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`, c = porF.get(f);
      cel += c ? `<div class="dia clic c-${c.veredicto}" data-f="${f}" title="${fechaLinda(f)}: ${mon(c.precio)} · ${NOM_VER[c.veredicto]} (habitual ${mon(c.mediana)})${c.motivo ? ' · ' + c.motivo : ''}">${Math.round(c.precio * (estado.ajustes.moneda === 'PEN' ? TC : 1))}<small>${dia}</small></div>` : `<div class="dia vacio"><small>${dia}</small></div>`;
    }
    html.push(`<div class="mes"><h3>${d0.toLocaleDateString('es-PE', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h3><div class="grid">${cel}</div></div>`);
  }
  $('#ru-cal').innerHTML = `<div class="meses">${html.join('')}</div>`;
}

function barras(vals, etiquetas, resaltar) {
  const W = 620, H = 160, max = Math.max(...vals.filter(v => v != null)), bw = W / vals.length;
  return `<svg viewBox="0 0 ${W} ${H + 24}" width="100%" style="max-width:700px">${vals.map((v, i) => {
    if (v == null) return '';
    const h = (v / max) * H, bajo = v <= Math.min(...vals.filter(x => x != null)) * 1.05;
    return `<rect x="${i * bw + 6}" y="${H - h}" width="${bw - 12}" height="${h}" rx="3" fill="${bajo ? '#7c3aed' : (i === resaltar ? '#a5b4fc' : '#d9d6ee')}"/><text x="${i * bw + bw / 2}" y="${H - h - 4}" text-anchor="middle">${Math.round(v * (estado.ajustes.moneda === 'PEN' ? TC : 1))}</text><text x="${i * bw + bw / 2}" y="${H + 16}" text-anchor="middle">${etiquetas[i]}</text>`;
  }).join('')}</svg>`;
}
const pintarMeses = (res) => { $('#ru-meses').innerHTML = barras(res.porMes, ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'], new Date().getMonth()) + `<p class="nota">Mediana histórica de 24 meses (${estado.ajustes.moneda === 'PEN' ? 'S/' : 'US$'}, solo ida). En verde, los meses más baratos.</p>`; };
const pintarDow = (res) => { const ord = [1, 2, 3, 4, 5, 6, 0]; $('#ru-dow').innerHTML = barras(ord.map(i => res.porDow[i]), ord.map(i => DIAS[i]), -1); };

// ---------- detalle de una fecha y enlaces de compra ----------
const hhmm = (iso) => iso ? String(iso).slice(11, 16) : null;
const durTxt = (m) => m ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : null;
function bloqueVuelo(titulo, o, d, fecha, cot, det, hayDatosReales) {
  const aer = det?.aerolinea ? (AEROLINEAS[det.aerolinea] || [det.aerolinea, null]) : null;
  const datos = det ? [aer && `Aerolínea: <b>${aer[0]}</b>${det.vuelo ? ' · vuelo ' + det.aerolinea + det.vuelo : ''}`, hhmm(det.salida) && `Sale a las <b>${hhmm(det.salida)}</b>`, det.escalas != null && (det.escalas === 0 ? 'Directo' : `${det.escalas} escala(s)`), durTxt(det.duracion) && `Duración ${durTxt(det.duracion)}`].filter(Boolean).join(' · ') : '';
  const cab = `<h4>${titulo}: ${nombre(o)} → ${nombre(d)} · ${fechaLinda(fecha)}</h4>`;
  if (!cot) return `<div class="vuelo">${cab}${datos ? `<p>${datos}</p>` : ''}<p class="sub">Sin precio suelto de este tramo en caché${datos ? ' (el vuelo sale de la oferta de ida y vuelta)' : ''}.</p></div>`;
  return `<div class="vuelo">${cab}
    <div><span class="precio">${monDoble(cot.precio)}</span> ${etq(cot.veredicto)} <span class="sub">habitual ${mon(cot.mediana)} · ${cot.base === 'real' ? 'histórico real' : 'comparación preliminar'}${cot.motivo ? ' · ' + cot.motivo : ''}</span></div>
    <p>${datos || (hayDatosReales ? 'Sin detalle de aerolínea para esta fecha.' : '<b>Precio simulado (modo demo): no hay un vuelo real detrás.</b> Usa los enlaces para ver vuelos reales de esa fecha.')}</p></div>`;
}
const ETQ_CONSEJO = { comprar: '✅ Comprar', vigilar: '👀 Vigilar', esperar: '⏳ Esperar', cambiar: '↔️ Cambia de fecha' };
function bloqueConsejo(c, o, d) {
  const k = consejoCompra(c, HOY, { clase: claseRuta(o, d), baseReal: c.base === 'real' });
  return `<div class="consejo ${k.accion}"><b>${ETQ_CONSEJO[k.accion]}</b>${k.texto}<small>Regla orientativa, no una predicción. Confianza ${k.confianza}${k.confianza === 'baja' ? ' (aún sin suficiente histórico real)' : ''}.</small></div>`;
}
async function cargarEvolucion(o, d, fecha) {
  const cont = $('#dt-evo'); if (!cont || !rutaDatos?.real) return;
  const { serie } = await api(`/api/evolucion?o=${o}&d=${d}&fecha=${fecha}`);
  if (!$('#dt-evo')) return;
  if (!serie || serie.length < 2) { cont.innerHTML = `<p class="sub">📈 Evolución del precio: empezamos a seguir esta fecha${serie?.length ? ' el ' + serie[0][0] : ' hoy'}. Vuelve en unos días para ver si sube o baja.</p>`; return; }
  const W = 560, H = 80, p = serie.map(x => x[1]), min = Math.min(...p), max = Math.max(...p), rg = max - min || 1;
  const pts = serie.map(([, v], i) => `${(i / (serie.length - 1)) * (W - 20) + 10},${H - 10 - ((v - min) / rg) * (H - 24)}`).join(' ');
  const a = p[0], b = p[p.length - 1], dif = b - a;
  cont.innerHTML = `<h4>📈 Evolución de esta fecha (${serie.length} días guardados)</h4><svg viewBox="0 0 ${W} ${H + 14}"><polyline points="${pts}" fill="none" stroke="#7c3aed" stroke-width="2"/><text x="10" y="${H + 12}">${serie[0][0]}</text><text x="${W - 10}" y="${H + 12}" text-anchor="end">${serie[serie.length - 1][0]}</text></svg>
    <p class="sub">${mon(a)} → <b>${mon(b)}</b> ${dif === 0 ? '(sin cambio)' : dif < 0 ? `(bajó ${mon(-dif)})` : `(subió ${mon(dif)})`} · mínimo ${mon(min)}, máximo ${mon(max)}</p>`;
}
function abrirDetalle(fecha, vueltaElegida = null) {
  const R = rutaDatos; if (!R) return;
  const { o, d, noches } = R, cIda = R.ida.find(c => c.fecha === fecha);
  const fVuelta = noches ? (vueltaElegida || sumaDias(fecha, noches)) : null, cVue = noches ? R.vue.find(c => c.fecha === fVuelta) : null;
  const rtReal = noches ? R.rt.find(x => x.ida === fecha && x.vuelta === fVuelta) : null;
  const dIda = R.detIda[fecha] || (rtReal && { aerolinea: rtReal.aerolinea, vuelo: rtReal.vuelo, salida: rtReal.salida, escalas: rtReal.escalas, duracion: rtReal.duracion });
  const dVue = fVuelta ? (R.detVue[fVuelta] || (rtReal && { aerolinea: rtReal.aerolinea, salida: rtReal.regreso, escalas: rtReal.escalasVuelta, duracion: rtReal.duracionVuelta })) : null;
  const total = noches && cIda && cVue ? Math.round((cIda.precio + cVue.precio) * 0.92) : null;
  const pax = +$('#ru-pax').value || 1, links = enlacesCompra(o, d, fecha, fVuelta, pax);
  const directo = pax > 1 ? '' : rtReal?.link ? `<a class="btn primario" target="_blank" rel="noopener" href="${rtReal.link}">Comprar esta ida y vuelta en Aviasales ↗</a>` : (dIda?.link && !noches ? `<a class="btn primario" target="_blank" rel="noopener" href="${dIda.link}">Comprar este vuelo en Aviasales ↗</a>` : '');
  const ea = dIda?.aerolinea ? enlaceAerolinea(dIda.aerolinea, o, d, fecha, fVuelta, pax) : null;
  const aer = ea ? `<a class="btn" target="_blank" rel="noopener" href="${ea.url}">${ea.busqueda ? `Buscar en ${ea.nombre} (mismas fechas${pax > 1 && ea.pasajeros === false ? '; ajusta los pasajeros allí' : ''})` : `Portada de ${ea.nombre} (hay que buscar a mano)`} ↗</a>` : '';
  $('#dt-cuerpo').innerHTML = `<h3>${nombre(o)} → ${nombre(d)}</h3>
    ${bloqueVuelo('Ida', o, d, fecha, cIda, dIda, R.real)}
    ${cIda ? bloqueConsejo(cIda, o, d) : ''}
    <div id="dt-evo"></div>
    ${noches ? bloqueVuelo('Vuelta', d, o, fVuelta, cVue, dVue, R.real) : ''}
    ${rtReal ? `<p class="total">Precio real de ida y vuelta: <b>${mon(rtReal.precio)}</b> <small class="aprox">${aprox(rtReal.precio)}</small> · ${nomAer(rtReal.aerolinea)}${rtReal.escalas === 0 && rtReal.escalasVuelta === 0 ? ' · directo ida y vuelta' : ''} <small>(visto en búsquedas recientes)</small></p>` : ''}
    ${total && !rtReal ? `<p class="total">Total ida y vuelta estimado: <b>${mon(total)}</b> <small class="aprox">${aprox(total)}</small> <small>(suma con −8 % modelado; no hay ida y vuelta real guardado para estas fechas)</small></p>` : ''}
    ${pax > 1 ? `<p class="total">Para <b>${pax} pasajeros</b>: ${mon((rtReal?.precio ?? total ?? cIda?.precio ?? 0) * pax)} <small class="aprox">(${mon(rtReal?.precio ?? total ?? cIda?.precio ?? 0)} × ${pax}; tasas, equipaje y asientos aparte)</small></p>` : ''}
    <h4>Ir a comprar</h4>
    <div class="enlaces">${directo}${links.map(l => `<a class="btn${directo ? '' : (l.id === 'aviasales' ? ' primario' : '')}" target="_blank" rel="noopener" href="${l.url}">${l.nombre} ↗</a>`).join('')}${aer}</div>
    <p class="nota">Los enlaces abren la búsqueda con tu ruta y fechas ya puestas. El precio mostrado viene de búsquedas recientes y puede haber cambiado: confirma el total (equipaje, tasas) antes de pagar. Yo no compro por ti.</p>
    <div class="enlaces">${ESTATICO ? '' : `<button id="dt-alerta" data-f="${fecha}">🔔 Avisarme si baja el precio de esta fecha</button> `}<button id="dt-cerrar">Cerrar</button></div>`;
  $('#detalle').showModal();
  cargarEvolucion(o, d, fecha);
}

// ---------- alertas ----------
const nochesTxt = (n) => n ? `ida y vuelta ${n} noches` : 'solo ida';
function pintarAlertas() {
  $('#al-max').nextElementSibling.textContent = estado.ajustes.moneda === 'PEN' ? 'S/' : 'US$';
  $('#al-lista').innerHTML = estado.reglas.length ? `<table><tr><th>Ruta</th><th>Fechas</th><th>Condición</th><th></th></tr>${estado.reglas.map(r => `<tr><td>${nombre(r.origen)} → ${nombre(r.destino)}<br><small>${nochesTxt(r.noches)}</small></td><td>${r.desde} a ${r.hasta}</td><td>mejor ${Math.round(r.maxPercentil * 100)} % de su histórico${r.maxPrecio != null ? `, menos de ${mon(r.maxPrecio)}` : ''}</td><td><button data-del="${r.id}">Borrar</button></td></tr>`).join('')}</table>` : '<p class="nota">Aún no tienes alertas.</p>';
  $('#al-avisos').innerHTML = (estado.avisos.slice(0, 15).map(a => `<div class="aviso"><b>${a.titulo}</b><br>${a.mensaje}<br><small>${new Date(a.cuando).toLocaleString('es-PE')} · ${a.ntfy ? 'enviado al celular' : 'solo en esta web'} · <a href="${a.link}" target="_blank" rel="noopener">Ver en Google Flights ↗</a></small></div>`).join('')) || '<p class="nota">Sin avisos todavía. Última revisión: ' + (estado.ultimaRevision ? new Date(estado.ultimaRevision).toLocaleString('es-PE') : 'nunca') + '</p>';
}

async function pintarHistorial() {
  const h = await api('/api/historial-estado');
  $('#aj-hist').innerHTML = h.length ? `<p>Una foto por día y ruta. Para comparar solo con datos reales hacen falta ~40 observaciones comparables, así que unos días a pocas semanas según la ruta.</p><table><tr><th>Ruta</th><th>Días guardados</th><th>Desde</th></tr>${h.slice(0, 40).map(x => `<tr><td>${x.ruta}</td><td>${x.dias}</td><td>${x.desde}</td></tr>`).join('')}</table>${h.length > 40 ? `<p class="sub">…y ${h.length - 40} rutas más.</p>` : ''}` : 'Aún no hay datos guardados (necesitas el token de Travelpayouts y el servidor encendido).';
}
function pintarAjustes() {
  pintarHistorial();
  $('#aj-ntfy').value = estado.ajustes.ntfyTopic || ''; $('#aj-moneda').value = estado.ajustes.moneda; $('#aj-tc').value = estado.ajustes.tc; $('#aj-int').value = estado.ajustes.intervaloHoras;
  $('#aj-fuente').innerHTML = estado.proveedor === 'demo'
    ? `<p><b>Ahora: simulado.</b> Para precios reales y gratis: crea una cuenta en <a href="https://www.travelpayouts.com" target="_blank" rel="noopener">Travelpayouts</a>, activa la API de datos de Aviasales y copia tu token. Reinicia el servidor así: <code>TRAVELPAYOUTS_TOKEN=tu_token node servidor.mjs</code>. Esos datos vienen del caché de búsquedas de los últimos días: son orientativos, no una cotización en vivo; confirma siempre el precio al reservar.</p>`
    : '<p><b>Ahora: Travelpayouts (Aviasales).</b> Precios del caché de búsquedas recientes, orientativos; confirma al reservar.</p>';
}

// ---------- notificaciones del navegador ----------
function notificarNuevos() {
  const visto = localStorage.getItem('vb-visto') || '';
  const nuevos = estado.avisos.filter(a => a.cuando > visto);
  $('#nAv').hidden = !nuevos.length; $('#nAv').textContent = nuevos.length;
  if (nuevos.length && 'Notification' in window && Notification.permission === 'granted') nuevos.slice(0, 3).forEach(a => new Notification(a.titulo, { body: a.mensaje }));
  if (estado.avisos[0]) localStorage.setItem('vb-visto', estado.avisos[0].cuando);
}

// ---------- eventos ----------
document.addEventListener('click', async (e) => {
  const t = e.target;
  if (t.closest('#tabs button')) return ver(t.closest('#tabs button').dataset.v);
  const fl = t.closest('[data-f].clic, li.fl'); if (fl) return abrirDetalle(fl.dataset.f, fl.dataset.v || null);
  if (t.id === 'tc-guardar') { estado.ajustes.tc = +$('#tc-manual').value || 3.45; estado.ajustes.tcAuto = $('#tc-auto').checked; await guardar(); await cargarTC(); $('#tc-pop').open = false; return ver(document.querySelector('#tabs .on').dataset.v); }
  if (t.id === 'tc-moneda') { estado.ajustes.moneda = estado.ajustes.moneda === 'USD' ? 'PEN' : 'USD'; await guardar(); pintarTC(); $('#tc-moneda').textContent = 'Ver en ' + (estado.ajustes.moneda === 'USD' ? 'S/' : 'US$'); return ver(document.querySelector('#tabs .on').dataset.v); }
  if (t.id === 'dt-cerrar' || t.id === 'dt-x') return $('#detalle').close();
  if (t.id === 'dt-alerta') { $('#detalle').close(); $('#al-origen').value = rutaDatos.o; $('#al-destino').value = rutaDatos.d; $('#al-desde').value = t.dataset.f; $('#al-hasta').value = t.dataset.f; $('#al-nivel').value = '0.4'; return ver('alertas'); }
  if (t.id === 'detalle') return $('#detalle').close();
  const card = t.closest('.tarjeta, .chip');
  if (card) { $('#ru-origen').value = $('#ex-origen').value; $('#ru-destino').value = card.dataset.d; pendienteAbrir = card.dataset.f || null; return ver('ruta'); }
  if (t.dataset.del) { estado.reglas = estado.reglas.filter(r => r.id !== t.dataset.del); await guardar(); return pintarAlertas(); }
  if (t.id === 'ru-alerta') { $('#al-origen').value = $('#ru-origen').value; $('#al-destino').value = $('#ru-destino').value; return ver('alertas'); }
  if (t.id === 'al-revisar') { t.textContent = 'Revisando…'; await api('/api/revisar', { method: 'POST' }); await cargar(); t.textContent = 'Revisar ahora'; notificarNuevos(); return pintarAlertas(); }
  if (t.id === 'aj-guardar') {
    Object.assign(estado.ajustes, { ntfyTopic: $('#aj-ntfy').value.trim(), moneda: $('#aj-moneda').value, tc: +$('#aj-tc').value || 3.45, intervaloHoras: +$('#aj-int').value });
    await guardar(); await cargarTC(); t.textContent = 'Guardado ✓'; setTimeout(() => t.textContent = 'Guardar', 1500); return;
  }
  if (t.id === 'aj-probar') { estado.ajustes.ntfyTopic = $('#aj-ntfy').value.trim(); await guardar(); const r = await api('/api/probar-aviso', { method: 'POST' }); alert(r.ok ? 'Enviado. Mira tu celular.' : 'No se pudo: ' + r.motivo); return; }
  if (t.id === 'aj-notif') { const p = await Notification.requestPermission(); alert(p === 'granted' ? 'Listo: verás avisos mientras esta pestaña esté abierta.' : 'El navegador no lo permitió.'); }
});
document.addEventListener('change', (e) => {
  if (e.target.closest('#v-explorar') && e.target.id !== 'ex-fer') { if (e.target.id === 'ex-origen') { estado.ajustes.origen = e.target.value; } pintarExplorar(); }
  if (e.target.closest('#v-ruta')) pintarRuta();
});
$('#al-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const o = $('#al-origen').value, d = $('#al-destino').value;
  if (o === d) return alert('Origen y destino deben ser distintos.');
  const max = $('#al-max').value;
  estado.reglas.push({ id: 'r' + Date.now().toString(36), origen: o, destino: d, desde: $('#al-desde').value, hasta: $('#al-hasta').value, noches: +$('#al-noches').value, maxPercentil: +$('#al-nivel').value, maxPrecio: max ? aUSD(+max) : null, activa: true });
  await guardar(); pintarAlertas();
});

$('#ex-fer').addEventListener('toggle', () => pintarExplorar());
(async () => {
  await cargar(); await cargarTC(); $('#tc-moneda').textContent = 'Ver en ' + (estado.ajustes.moneda === 'USD' ? 'S/' : 'US$'); banner(); llenarSelects(); pintarExplorar(); notificarNuevos();
  setInterval(async () => { await cargar(); notificarNuevos(); }, 10 * 60e3);
})();
