import test from 'node:test';
import assert from 'node:assert/strict';
import { consejoCompra, feriadosPeru, finesLargos, resumenCompanias, idaVueltaPorNoches, enlaceAerolinea, enlacesCompra, precioModelo, historicoEstimado, evaluar, cotizar, conVeredicto, evaluarRegla, pascua, factorFeriado, mejoresViajes, cuantil, sumaDias, explorar } from '../public/motor.js';
import { AEROPUERTOS } from '../public/aeropuertos.js';
const HOY = '2026-11-29';

test('Pascua 2027 = 28 marzo', () => assert.equal(pascua(2027), '2027-03-28'));
test('feriados suben el precio', () => { assert.ok(factorFeriado('2027-07-28').f > 1.3); assert.equal(factorFeriado('2027-05-12').f, 1); });
test('modelo determinista y plausible', () => {
  assert.equal(precioModelo('LIM', 'CUZ', '2027-03-10'), precioModelo('LIM', 'CUZ', '2027-03-10'));
  const dom = precioModelo('LIM', 'CUZ', '2027-05-12'), int = precioModelo('LIM', 'EZE', '2027-05-12');
  assert.ok(dom > 30 && dom < 250 && int > dom);
});
test('última hora es más cara que 40 días antes', () => {
  assert.ok(precioModelo('LIM', 'CUZ', '2027-05-12', { anticipacion: 2 }) > precioModelo('LIM', 'CUZ', '2027-05-12', { anticipacion: 40 }));
});
test('histórico: 24 meses de fechas pasadas', () => { const h = historicoEstimado('LIM', 'AQP', HOY); assert.ok(h.length > 700 && h.every(x => x.fecha < HOY)); });
test('evaluar: percentil y veredicto coherentes', () => {
  const h = historicoEstimado('LIM', 'CUZ', HOY);
  const barato = evaluar(h, '2027-05-12', 1), caro = evaluar(h, '2027-05-12', 9999);
  assert.equal(barato.veredicto, 'chollo'); assert.equal(caro.veredicto, 'caro'); assert.ok(barato.ahorroPct > 0.5);
});
test('cotizar usa precios reales cuando existen y omite días sin dato', () => {
  const reales = new Map([[sumaDias(HOY, 5), 77]]);
  const c = cotizar('LIM', 'CUZ', HOY, { reales });
  assert.deepEqual(c.map(x => [x.precio, x.fuente]), [[77, 'real']]);
});
test('regla: solo devuelve fechas dentro de la ventana y bajo el percentil', () => {
  const r = evaluarRegla({ origen: 'LIM', destino: 'CUZ', desde: '2027-02-01', hasta: '2027-03-31', maxPercentil: 0.25 }, HOY);
  assert.ok(r.length > 0 && r.every(c => c.fecha >= '2027-02-01' && c.fecha <= '2027-03-31' && c.percentil <= 0.25));
  const tope = evaluarRegla({ origen: 'LIM', destino: 'CUZ', desde: '2027-02-01', hasta: '2027-03-31', maxPercentil: 1, maxPrecio: 60 }, HOY);
  assert.ok(tope.every(c => c.precio <= 60));
});
test('mejoresViajes respeta noches y ordena por precio', () => {
  const h = historicoEstimado('LIM', 'CUZ', HOY), hv = historicoEstimado('CUZ', 'LIM', HOY);
  const v = mejoresViajes(conVeredicto(cotizar('LIM', 'CUZ', HOY), h), conVeredicto(cotizar('CUZ', 'LIM', HOY, { dias: 340 }), hv), 7, 5);
  assert.equal(v.length, 5); assert.ok(v.every((x, i) => i === 0 || x.precio >= v[i - 1].precio));
  assert.ok(v.every(x => Math.round((new Date(x.vuelta) - new Date(x.ida)) / 864e5) === 7));
});
test('explorar cubre interior y Sudamérica desde Lima', () => {
  const e = explorar('LIM', HOY); const esperados = AEROPUERTOS.filter(a => a.zona !== 'lima').length;
  assert.equal(e.length, esperados);
});
test('cuantil', () => assert.equal(cuantil([1, 2, 3, 4, 5], 0.5), 3));

test('histórico real: con pocos datos devuelve null y cae al estimado', () => {
  const pocos = Array.from({ length: 10 }, (_, i) => ({ fecha: '2027-03-10', precio: 50 + i }));
  assert.equal(evaluar(pocos, '2027-03-10', 40, { real: true }), null);
  const est = historicoEstimado('LIM', 'CUZ', HOY);
  const r = conVeredicto([{ fecha: '2027-03-10', precio: 60, fuente: 'real' }], est, pocos)[0];
  assert.equal(r.base, 'estimado');
});
test('histórico real: con suficientes datos se usa y compara la misma fecha vista otros días', () => {
  const obs = Array.from({ length: 60 }, (_, i) => ({ fecha: '2027-03-10', precio: 60 + (i % 30) }));
  const r = conVeredicto([{ fecha: '2027-03-10', precio: 55, fuente: 'real' }], historicoEstimado('LIM', 'CUZ', HOY), obs)[0];
  assert.equal(r.base, 'real'); assert.equal(r.veredicto, 'chollo'); assert.equal(r.muestras, 60);
});
test('un precio simulado nunca se compara con histórico real', () => {
  const obs = Array.from({ length: 60 }, () => ({ fecha: '2027-03-10', precio: 60 }));
  const r = conVeredicto([{ fecha: '2027-03-10', precio: 55, fuente: 'simulado' }], historicoEstimado('LIM', 'CUZ', HOY), obs)[0];
  assert.equal(r.base, 'estimado');
});

test('calibración: precios reales mucho más bajos que el estimado no generan chollos en masa', () => {
  const est = historicoEstimado('LIM', 'CUZ', HOY);
  const cot = cotizar('LIM', 'CUZ', HOY).slice(0, 60).map(c => ({ ...c, precio: Math.round(c.precio * 0.5), fuente: 'real' }));
  const chollos = conVeredicto(cot, est).filter(c => c.veredicto === 'chollo').length;
  assert.ok(chollos / cot.length < 0.3, 'chollos: ' + chollos);
  assert.ok(conVeredicto(cot, est).every(c => c.base === 'estimado calibrado'));
});

test('enlaces de compra: solo ida e ida y vuelta', () => {
  const a = enlacesCompra('LIM', 'CUZ', '2026-12-12'), b = enlacesCompra('LIM', 'CUZ', '2026-12-12', '2026-12-19');
  assert.equal(a.find(x => x.id === 'aviasales').url, 'https://www.aviasales.com/search/LIM1212CUZ1');
  assert.equal(b.find(x => x.id === 'aviasales').url, 'https://www.aviasales.com/search/LIM1212CUZ19121');
  assert.ok(a.find(x => x.id === 'skyscanner').url.endsWith('/lim/cuz/261212/'));
  assert.ok(b.find(x => x.id === 'skyscanner').url.endsWith('/261212/261219/'));
  assert.ok(b.find(x => x.id === 'kayak').url.endsWith('LIM-CUZ/2026-12-12/2026-12-19'));
});

test('enlace de aerolínea: SKY va a la búsqueda; otras a su portada', () => {
  assert.equal(enlaceAerolinea('H2', 'LIM', 'CUZ', '2026-12-12').url, 'https://initial-sale.skyairline.com/es/peru?origin=LIM&destination=CUZ&departureDate=2026-12-12&flightType=OW&ADT=1');
  assert.ok(enlaceAerolinea('H2', 'LIM', 'CUZ', '2026-12-12', '2026-12-19').url.includes('arrivalDate=2026-12-19&flightType=RT'));
  const co = enlaceAerolinea('CM', 'LIM', 'BOG', '2026-12-12'); assert.equal(co.busqueda, false);
  assert.equal(enlaceAerolinea('ZZ', 'LIM', 'CUZ', '2026-12-12'), null);
});

test('resumen por compañías cuenta fechas donde cada una tiene el mejor precio visto', () => {
  const r = resumenCompanias({ '2026-12-01': { H2: 50 }, '2026-12-02': { H2: 60, LA: 55 }, '2026-12-03': { LA: 70 } });
  assert.equal(r[0].cod, 'LA'); assert.equal(r.reduce((s, x) => s + x.fechas, 0), 3);
  assert.deepEqual(r.map(x => [x.cod, x.fechas, x.min]).sort(), [['H2', 1, 50], ['LA', 2, 55]]);
  assert.equal(resumenCompanias({ '2026-12-01': { H2: 50 }, '2026-12-02': { LA: 55 } }, new Set(['2026-12-02'])).length, 1);
});
test('ida y vuelta reales: exactas por noches o las más cercanas', () => {
  const l = [{ noches: 3, precio: 80 }, { noches: 3, precio: 70 }, { noches: 7, precio: 90 }];
  assert.deepEqual(idaVueltaPorNoches(l, 3).items.map(x => x.precio), [70, 80]);
  const c = idaVueltaPorNoches(l, 6); assert.equal(c.exacto, false); assert.equal(c.items[0].noches, 7);
  assert.deepEqual(idaVueltaPorNoches([], 3), { items: [], exacto: false });
});

test('consejo de compra: chollo compra; caro con tiempo espera; pocos días compra', () => {
  assert.equal(consejoCompra({ veredicto: 'chollo', fecha: '2027-05-01' }, HOY).accion, 'comprar');
  assert.equal(consejoCompra({ veredicto: 'caro', fecha: '2027-05-01' }, HOY).accion, 'esperar');
  assert.equal(consejoCompra({ veredicto: 'caro', fecha: '2026-12-20' }, HOY).accion, 'comprar'); // 21 días
  assert.equal(consejoCompra({ veredicto: 'normal', fecha: '2027-05-01' }, HOY).accion, 'vigilar');
  assert.equal(consejoCompra({ veredicto: 'normal', fecha: '2027-05-01' }, HOY, { baseReal: true }).confianza, 'media');
});
test('feriados del Perú: Semana Santa 2027 y fines de semana largos', () => {
  const f = feriadosPeru(2027); assert.ok(f.some(x => x.fecha === '2027-03-25' && x.nombre === 'Jueves Santo'));
  const fl = finesLargos('2027-06-01', 120);
  assert.equal(fl.find(x => x.fecha === '2027-07-28'), undefined); // miércoles: no hay puente
  assert.ok(fl.find(x => x.fecha === '2027-07-29').tipo.startsWith('posible puente')); // jueves
  assert.ok(fl.every(x => x.desde <= x.hasta && x.fecha >= '2027-06-01'));
});
test('enlace LATAM marcado como no verificado', () => {
  const l = enlaceAerolinea('LA', 'LIM', 'CUZ', '2026-12-12'); assert.ok(l.url.includes('ofertas-vuelos') && l.url.includes('trip=OW') && l.noVerificado);
});

test('JetSMART y pasajeros en los enlaces', () => {
  const j = enlaceAerolinea('JA', 'LIM', 'CUZ', '2026-12-12', '2026-12-19');
  assert.equal(j.url, 'https://booking.jetsmart.com/Flight/InternalSelect?c=true&mon=true&cur=USD&culture=es-PE&dd1=2026-12-12&o1=LIM&d1=CUZ&r=true&dd2=2026-12-19');
  assert.ok(enlaceAerolinea('JA', 'LIM', 'CUZ', '2026-12-12').url.endsWith('&r=false'));
  assert.ok(enlaceAerolinea('H2', 'LIM', 'CUZ', '2026-12-12', null, 3).url.endsWith('ADT=3'));
  assert.ok(enlaceAerolinea('LA', 'LIM', 'CUZ', '2026-12-12', null, 2).url.includes('adt=2'));
  assert.ok(enlacesCompra('LIM', 'CUZ', '2026-12-12', '2026-12-19', 2).find(x => x.id === 'aviasales').url.endsWith('CUZ19122'));
  assert.ok(enlacesCompra('LIM', 'CUZ', '2026-12-12', null, 1).find(x => x.id === 'aviasales').url.endsWith('CUZ1'));
});
