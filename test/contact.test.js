'use strict';

// Lokale Tests ohne Netz und ohne Mailversand: createTransport wird ersetzt.
const test = require('node:test');
const assert = require('node:assert');
const { Readable } = require('node:stream');
const handler = require('../api/contact.js');

Object.assign(process.env, {
  SMTP_HOST: 'smtp.invalid', SMTP_USER: 'u', SMTP_PASS: 'p',
  CONTACT_FROM: 'from@example.invalid', CONTACT_TO: 'to@example.invalid',
});

let sent = [];
handler.createTransport = () => ({ sendMail: async mail => { sent.push(mail); } });

const VALID = { 'E-Mail': 'kunde@example.com', Nachricht: 'Testanfrage' };

async function post(body, { type = 'application/json' } = {}) {
  sent = [];
  handler._internal.hits.clear();
  const raw = type === 'application/json' ? JSON.stringify(body) : new URLSearchParams(body).toString();
  const req = Readable.from([Buffer.from(raw)]);
  req.method = 'POST';
  req.headers = { origin: 'https://www.baltic-wasserveredlung.de', 'content-type': type };
  let text = '';
  const res = { statusCode: 0, setHeader() {}, end(t) { text = t; } };
  await handler(req, res);
  return { status: res.statusCode, body: JSON.parse(text), sent: sent.length };
}

// B1: Die Uhr des Besuchers darf keine Rolle spielen
test('Besucheruhr 10 Minuten vor: Anfrage wird versendet', async () => {
  const r = await post({ ...VALID, _t: String(Date.now() + 600000) });
  assert.strictEqual(r.sent, 1);
});

test('Ausfuelldauer ab 3 s: Versand', async () => {
  const r = await post({ ...VALID, _ms: 3000 });
  assert.strictEqual(r.sent, 1);
});

test('Ausfuelldauer unter 3 s: stiller Verwurf mit Protokoll ohne Personendaten', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const r = await post({ ...VALID, _ms: 500 });
  assert.deepStrictEqual([r.status, r.sent], [200, 0]);
  assert.strictEqual(warn.mock.callCount(), 1);
  assert.ok(!warn.mock.calls[0].arguments.join(' ').includes('kunde@'));
});

// B5
test('Honeypot bw_leer: stiller Verwurf', async t => {
  t.mock.method(console, 'warn', () => {});
  const r = await post({ ...VALID, _ms: 9000, bw_leer: 'x' });
  assert.deepStrictEqual([r.status, r.sent], [200, 0]);
});

test('Autofill-Feld "website" verwirft nichts mehr', async () => {
  const r = await post({ ...VALID, _ms: 9000, website: 'https://example.com' });
  assert.strictEqual(r.sent, 1);
});

test('ohne JavaScript (klassisches Formular, kein _ms): Versand', async () => {
  const r = await post({ ...VALID, bw_leer: '' }, { type: 'application/x-www-form-urlencoded' });
  assert.strictEqual(r.sent, 1);
});

test('leeres _ms wird nicht als 0 gewertet', async () => {
  const r = await post({ ...VALID, _ms: '' });
  assert.strictEqual(r.sent, 1);
});

test('Validierungsfehler nennt die Felder', async () => {
  const r = await post({ 'E-Mail': 'a@b', Telefon: '0172 mobil', Nachricht: 'Hallo', _ms: 9000 });
  assert.strictEqual(r.status, 400);
  assert.deepStrictEqual(r.body.fields.sort(), ['email', 'telefon']);
});
