import test from 'node:test';
import assert from 'node:assert/strict';
import { autorizado, bloqueada, registrarFallo, mismoOrigen } from '../servidor.mjs';
const basic = (p) => 'Basic ' + Buffer.from('x:' + p).toString('base64');

test('sin clave configurada se permite; con clave exige la correcta', () => {
  assert.equal(autorizado(undefined, ''), true);
  assert.equal(autorizado(undefined, 'secreta'), false);
  assert.equal(autorizado('Bearer abc', 'secreta'), false);
  assert.equal(autorizado(basic('mala'), 'secreta'), false);
  assert.equal(autorizado(basic('secreta'), 'secreta'), true);
  assert.equal(autorizado(basic('con:dos puntos'), 'con:dos puntos'), true); // la clave puede tener ':'
});
test('bloqueo tras 10 fallos y liberación a los 10 minutos', () => {
  const ip = 'prueba-1', t0 = 1_000_000;
  for (let i = 0; i < 9; i++) registrarFallo(ip, t0);
  assert.equal(bloqueada(ip, t0), false);
  registrarFallo(ip, t0);
  assert.equal(bloqueada(ip, t0 + 1000), true);
  assert.equal(bloqueada('otra-ip', t0), false);
  assert.equal(bloqueada(ip, t0 + 601_000), false);
});
test('origen: sin cabecera pasa; ajeno se rechaza; propio pasa', () => {
  assert.equal(mismoOrigen({ headers: { host: 'a.com' } }), true);
  assert.equal(mismoOrigen({ headers: { host: 'a.com', origin: 'https://a.com' } }), true);
  assert.equal(mismoOrigen({ headers: { host: 'a.com', origin: 'https://malo.com' } }), false);
  assert.equal(mismoOrigen({ headers: { host: 'a.com', origin: 'basura' } }), false);
});
