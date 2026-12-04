import assert from 'node:assert/strict';
import test from 'node:test';
import { getCameraCrop, getCodeMarkerSize, getContainedFrame, getSafeWebLink } from '../components/qr-scanner/scan-geometry.ts';

test('portrait camera capture matches the visible center crop rather than the hidden sides', () => {
  const crop = getCameraCrop({ width: 1920, height: 1080 }, { width: 390, height: 600 });
  assert.ok(crop);
  assert.equal(crop.sx, 609);
  assert.equal(crop.sy, 0);
  assert.equal(crop.sw, 702);
  assert.equal(crop.sh, 1080);
  assert.equal(crop.width, 702);
  assert.equal(crop.height, 1080);
});

test('landscape capture is capped in size without distorting the visible frame', () => {
  const crop = getCameraCrop({ width: 2160, height: 3840 }, { width: 800, height: 400 });
  assert.ok(crop);
  assert.equal(crop.sx, 0);
  assert.equal(crop.sy, 1380);
  assert.equal(crop.width, 1280);
  assert.equal(crop.height, 640);
});

test('a frozen portrait frame remains centered and aligned after landscape rotation', () => {
  const fit = getContainedFrame({ width: 600, height: 1000 }, { width: 800, height: 300 });
  assert.deepEqual(fit, { scale: 0.3, x: 310, y: 0, width: 180, height: 300 });
  assert.equal(300 * fit!.scale + fit!.x, 400);
  assert.equal(500 * fit!.scale + fit!.y, 150);
});

test('code-number markers scale with the QR size but preserve a reachable touch target', () => {
  const small = getCodeMarkerSize(100, 0.8);
  const medium = getCodeMarkerSize(300, 0.8);
  const large = getCodeMarkerSize(600, 0.8);

  assert.equal(small, 44);
  assert.ok(medium > small && medium < large);
  assert.equal(large, 76);
});

test('invalid code geometry falls back to the minimum accessible marker size', () => {
  for (const side of [0, -10, NaN, Infinity]) {
    assert.equal(getCodeMarkerSize(side, 0.5), 44);
  }
});

test('unready or invalid frame dimensions do not produce drawable geometry', () => {
  for (const width of [0, -1, NaN, Infinity]) {
    assert.equal(getCameraCrop({ width, height: 100 }, { width: 390, height: 600 }), null);
    assert.equal(getContainedFrame({ width: 600, height: 1000 }, { width, height: 300 }), null);
  }
});

test('only deliberate HTTP(S) navigation is offered for scanned text', () => {
  assert.equal(getSafeWebLink('https://example.com/path'), 'https://example.com/path');
  assert.equal(getSafeWebLink(' http://example.com '), 'http://example.com/');
  for (const text of ['javascript:alert(1)', 'data:text/html,test', 'file:///test', '//example.com', '普通文本']) {
    assert.equal(getSafeWebLink(text), null);
  }
});
