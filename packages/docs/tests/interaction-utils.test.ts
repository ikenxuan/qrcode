import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findClipboardImage,
  isEditableClipboardTarget,
  formatDuration,
  isSupportedImage,
  measureDuration,
} from '../components/qrcode-playground/interaction-utils.ts';

test('findClipboardImage returns the pasted image file', () => {
  const image = { name: 'code.png', type: 'image/png' } as File;
  const text = { kind: 'string', type: 'text/plain', getAsFile: () => null };
  const item = { kind: 'file', type: 'image/png', getAsFile: () => image };

  assert.equal(findClipboardImage({ items: [text, item], files: [] }), image);
});

test('findClipboardImage falls back to clipboard files and ignores text', () => {
  const image = { name: 'capture.webp', type: 'image/webp' } as File;

  assert.equal(findClipboardImage({ items: [], files: [image] }), image);
  assert.equal(findClipboardImage({ items: [], files: [] }), null);
  assert.equal(findClipboardImage(null), null);
});

test('isSupportedImage accepts only formats the local scanner supports', () => {
  assert.equal(isSupportedImage({ type: 'image/png' }), true);
  assert.equal(isSupportedImage({ type: 'image/jpeg' }), true);
  assert.equal(isSupportedImage({ type: 'image/webp' }), true);
  assert.equal(isSupportedImage({ type: 'image/gif' }), false);
  assert.equal(isSupportedImage(null), false);
});

test('measureDuration clamps invalid and negative intervals and keeps sub-millisecond precision', () => {
  assert.equal(measureDuration(10, 12.3456), 2.346);
  assert.equal(measureDuration(10, 9), 0);
  assert.equal(measureDuration(Number.NaN, 12), 0);
});

test('formatDuration renders short and long QR task timings consistently', () => {
  assert.equal(formatDuration(null), '—');
  assert.equal(formatDuration(0.23), '<1 ms');
  assert.equal(formatDuration(2.36), '2.4 ms');
  assert.equal(formatDuration(14.6), '15 ms');
});


test('isEditableClipboardTarget leaves normal text pastes to the focused field', () => {
  assert.equal(isEditableClipboardTarget({ tagName: 'INPUT', isContentEditable: false }), true);
  assert.equal(isEditableClipboardTarget({ tagName: 'TEXTAREA', isContentEditable: false }), true);
  assert.equal(isEditableClipboardTarget({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(isEditableClipboardTarget({ tagName: 'BUTTON', isContentEditable: false }), false);
  assert.equal(isEditableClipboardTarget(null), false);
});
