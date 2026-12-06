import assert from 'node:assert/strict';
import test from 'node:test';
import { getOverlayShape, getOverlayStrokeWidth, type OverlayShape } from '../components/qrcode-playground/annotate.ts';
import type { ScanDetails } from '../components/qrcode-playground/types.ts';

function qrDetails(side: number, width = 8000, height = 6000): ScanDetails {
  return {
    text: 'small QR in a screenshot',
    width,
    height,
    points: [{ x: 100, y: 200 }, { x: 100 + side, y: 200 }, { x: 100, y: 200 + side }],
    circle: null,
  };
}

function qrStrokeWidth(details: ScanDetails) {
  const shape = getOverlayShape(details);
  assert.ok(shape);
  return getOverlayStrokeWidth(shape);
}

function rectangle(width: number, height = width): OverlayShape {
  return {
    kind: 'polygon',
    points: [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }],
  };
}

test('a small QR in a large screenshot keeps a thin annotation', () => {
  const stroke = qrStrokeWidth(qrDetails(40));
  assert.ok(stroke > 0 && stroke <= 1, `small QR stroke should be at most 1px, got ${stroke}`);
});

test('surrounding image dimensions do not change the same QR annotation', () => {
  assert.equal(qrStrokeWidth(qrDetails(40, 8000, 6000)), qrStrokeWidth(qrDetails(40, 400, 300)));
});

test('small and large QR codes in the same image receive individual stroke widths', () => {
  const small = qrStrokeWidth(qrDetails(40));
  const large = qrStrokeWidth(qrDetails(400));
  assert.ok(Math.abs(large / small - 10) < 1e-10);
});

test('rotated and narrow polygons use their shortest edge instead of the image or bounding box', () => {
  const rotated: OverlayShape = {
    kind: 'polygon',
    points: [{ x: 100, y: 100 }, { x: 124, y: 132 }, { x: 92, y: 156 }, { x: 68, y: 124 }],
  };
  const squareStroke = getOverlayStrokeWidth(rectangle(40));
  assert.equal(getOverlayStrokeWidth(rotated), squareStroke);
  assert.equal(getOverlayStrokeWidth(rectangle(400, 40)), squareStroke);
});

test('circular codes use their own diameter for the annotation', () => {
  assert.equal(
    getOverlayStrokeWidth({ kind: 'circle', cx: 4000, cy: 3000, r: 20 }),
    getOverlayStrokeWidth(rectangle(40)),
  );
});

test('tiny codes can use a subpixel stroke without a fixed minimum covering them', () => {
  const stroke = getOverlayStrokeWidth(rectangle(2));
  assert.ok(stroke > 0 && stroke < 0.1);
});

test('resizing the annotation preserves the stroke proportion', () => {
  const scale = 4096 / 8000;
  assert.ok(Math.abs(
    getOverlayStrokeWidth(rectangle(40)) * scale - getOverlayStrokeWidth(rectangle(40 * scale)),
  ) < 1e-10);
});

test('degenerate or invalid geometry does not produce an invalid stroke width', () => {
  const shapes: OverlayShape[] = [
    { kind: 'polygon', points: [] },
    rectangle(0),
    rectangle(Number.NaN),
    rectangle(Number.POSITIVE_INFINITY),
    { kind: 'circle', cx: 0, cy: 0, r: -1 },
    { kind: 'circle', cx: 0, cy: 0, r: Number.NaN },
  ];
  for (const shape of shapes) assert.equal(getOverlayStrokeWidth(shape), 0);
});
