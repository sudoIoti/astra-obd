import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as c from '../docs/obd-core.js';

test('clean', () => {
  assert.deepEqual(c.cleanResponse('010C\r410C1AF8\r\r>', '010C'), ['410C1AF8']);
  assert.deepEqual(c.cleanResponse('SEARCHING...\r4100BE3EB811\r\r', '0100'), ['4100BE3EB811']);
  assert.deepEqual(c.cleanResponse('BUS INIT: ...OK\r41 00 BE 3E B8 11\r', '0100'), ['41 00 BE 3E B8 11']);
});
test('rpm/speed/temp', () => {
  assert.equal(c.decodePid(['410C1AF8'], 0x0c), 1726);
  assert.equal(c.decodePid(['41 0D 3C'], 0x0d), 60);
  assert.equal(c.decodePid(['41055A'], 0x05), 50);
  assert.equal(c.decodePid(['NO DATA'], 0x05), null);
  // two ECUs
  assert.equal(c.decodePid(['7E8 03 41 0D 3C'.replace('7E8 03 ','')], 0x0d), 60);
});
test('supported', () => {
  const s = c.parseSupported(['4100BE3EB811'], 0);
  for (const p of [1,3,4,5,6,7,0x0b,0x0c,0x0d,0x0e,0x0f,0x11,0x13,0x14,0x15,0x1c,0x20]) assert.ok(s.has(p), 'pid '+p);
  assert.ok(!s.has(2));
});
test('dtc decode', () => {
  assert.equal(c.decodeDTC(0x01, 0x33), 'P0133');
  assert.equal(c.decodeDTC(0x41, 0x23), 'C0123');
  assert.equal(c.decodeDTC(0xC1, 0x00), 'U0100');
  assert.equal(c.decodeDTC(0x03, 0x00), 'P0300');
});
test('dtc ISO/KWP', () => {
  assert.deepEqual(c.parseDTCs(['43 01 33 03 00 00 00'], false), ['P0133', 'P0300']);
  assert.deepEqual(c.parseDTCs(['43013303000001', '43017100000000'], false), ['P0133','P0300','P0001','P0171']);
  assert.deepEqual(c.parseDTCs(['43000000000000'], false), []);
});
test('dtc CAN', () => {
  assert.deepEqual(c.parseDTCs(['43020133030000'], true), ['P0133','P0300']);
  assert.deepEqual(c.parseDTCs(['00A','0:43040133030001','1:71010200000000'], true), ['P0133','P0300','P0171','P0102']);
  assert.deepEqual(c.parseDTCs(['4300'], true), []);
  assert.deepEqual(c.parseDTCs(['47010420'], true, 0x47), ['P0420']);
});
test('protocol', () => {
  assert.equal(c.parseProtocolNumber(['A3']), '3');
  assert.equal(c.parseProtocolNumber(['6']), '6');
});
test('elm client with fake transport', async () => {
  const t = { write(s) { const cmd = s.trim(); setTimeout(() => {
    const map = { ATZ: 'ELM327 v1.5', '0100': 'SEARCHING...\r4100BE3EB811', ATDPN: 'A5', '0120': '4120A0000000', '03': '430133030000', '07': 'NO DATA', '04': '44', '010C': '410C1AF8' };
    t.onData(cmd + '\r' + (map[cmd] ?? 'OK') + '\r\r>');
  }, 1); } };
  const e = new c.ELM327(t);
  const info = await e.init();
  assert.equal(info.protocol, '5');
  assert.ok(info.supported.has(0x21));
  const [r1, r2] = await Promise.all([e.readPid(0x0c), e.readPid(0x0c)]);
  assert.equal(r1, 1726); assert.equal(r2, 1726);
  assert.deepEqual(await e.readDTCs(), { stored: ['P0133','P0300'], pending: [] });
  assert.equal(await e.clearDTCs(), true);
});
import { analyze } from '../docs/insights.js';
test('insights', () => {
  const r = analyze({ 0x0c: 800, 0x0d: 0, 0x05: 112, 0x06: 10, 0x07: 12, battery: 12.4 }, { stored: ['P0301'], pending: [] });
  const titles = r.map((x) => x.level + ':' + x.title);
  assert.equal(r[0].level, 'danger');
  assert.ok(titles.some((t) => t.includes('superaquecendo')));
  assert.ok(titles.some((t) => t.includes('Mistura pobre')));
  assert.ok(titles.some((t) => t.includes('Carga baixa')));
  assert.ok(titles.some((t) => t.includes('combustão')));
  assert.equal(analyze({ 0x0c: 850, 0x0d: 0, 0x05: 90, battery: 14.1 }, { stored: [], pending: [] })[0].level, 'ok');
});
