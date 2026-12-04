import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import * as devHttps from '../scripts/dev-https-utils.mjs';

test('LAN certificates include private IPv4 addresses without loopback, VPN benchmark ranges, or duplicates', () => {
  const entry = (address, internal = false, family = 'IPv4') => ({ address, internal, family });
  assert.deepEqual(devHttps.getLanAddresses({
    ethernet: [entry('192.168.1.58'), entry('fe80::1', false, 'IPv6')],
    wifi: [entry('192.168.1.58'), entry('10.0.0.8')],
    docker: [entry('172.20.0.1')],
    other: [entry('172.32.0.1'), entry('198.18.0.1'), entry('169.254.1.2'), entry('8.8.8.8')],
    loopback: [entry('127.0.0.1', true), entry('10.1.1.1', true)],
  }), ['192.168.1.58', '10.0.0.8', '172.20.0.1']);
});

test('certificate download server exposes only the public certificate and installation instructions', async (context) => {
  const certificate = Buffer.from('public certificate fixture');
  const server = createServer(devHttps.createCertificateHandler(certificate, 'https://192.168.1.58:3443/'));
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    server.closeAllConnections();
  }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  const downloaded = await fetch(`${base}/qrcode-dev-ca.cer`);
  assert.equal(downloaded.status, 200);
  assert.equal(downloaded.headers.get('content-type'), 'application/x-x509-ca-cert');
  assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), certificate);

  const page = await fetch(base);
  assert.equal(page.status, 200);
  const instructions = await page.text();
  assert.match(instructions, /https:\/\/192\.168\.1\.58:3443\//);
  assert.match(instructions, /iPhone|iPad/);
  assert.match(instructions, /Android/);

  for (const path of ['/rootCA-key.pem', '/server-key.pem', '/../rootCA-key.pem']) {
    const response = await fetch(`${base}${path}`);
    assert.equal(response.status, 404);
  }
});
