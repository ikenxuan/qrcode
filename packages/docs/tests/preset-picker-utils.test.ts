import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findMatchingPreset, getInitialSlotValue, getPresetSections, getSlotValueOnCollapse } from '../components/qrcode-playground/preset-picker-utils.ts';

const options = ['one', 'two', 'three', 'four', 'five', 'six'].map((value) => ({ value }));

test('recovers the active preset from its appearance after a layout change, but not after a custom edit', () => {
  const presets = options.map((option) => ({ ...option, style: { color: option.value, size: 320 } }));
  const state = { color: 'six', size: 320, content: 'example', format: 'png' };
  assert.equal(findMatchingPreset(presets, state)?.value, 'six');
  assert.equal(findMatchingPreset(presets, { ...state, format: 'svg' })?.value, 'six');
  assert.equal(findMatchingPreset(presets, { ...state, size: 300 }), undefined);
});

test('promotes a selected overflow preset to slot four and returns the replaced preset to overflow', () => {
  assert.equal(typeof getPresetSections, 'function');

  const initial = getPresetSections(options, options[3].value);
  assert.deepEqual(initial.featured.map((option) => option.value), ['one', 'two', 'three', 'four']);
  assert.deepEqual(initial.overflow.map((option) => option.value), ['five', 'six']);

  const refreshed = getPresetSections(options, 'six');
  assert.deepEqual(refreshed.featured.map((option) => option.value), ['one', 'two', 'three', 'six']);
  assert.deepEqual(refreshed.overflow.map((option) => option.value), ['four', 'five']);
});

test('keeps the default fourth preset when the current style is custom or unavailable', () => {
  const custom = getPresetSections(options, undefined);
  const unavailable = getPresetSections(options, 'removed-preset');

  assert.deepEqual(custom.featured.map((option) => option.value), ['one', 'two', 'three', 'four']);
  assert.deepEqual(unavailable.featured.map((option) => option.value), ['one', 'two', 'three', 'four']);
});

test('restores the selected overflow preset into slot four when a picker is remounted', () => {
  assert.equal(getInitialSlotValue(options, 'six'), 'six');
  assert.equal(getInitialSlotValue(options, 'two'), 'four');
  assert.equal(getInitialSlotValue(options, undefined), 'four');
  assert.equal(getInitialSlotValue(options.slice(0, 3), 'three'), undefined);
});

test('falls back to the default slot instead of duplicating a style from the first three', () => {
  const result = getPresetSections(options, 'two');

  assert.deepEqual(result.featured.map((option) => option.value), ['one', 'two', 'three', 'four']);
  assert.deepEqual(result.overflow.map((option) => option.value), ['five', 'six']);
});

test('does not create a fourth slot when fewer than four presets exist', () => {
  const result = getPresetSections(options.slice(0, 3), undefined);

  assert.deepEqual(result.featured.map((option) => option.value), ['one', 'two', 'three']);
  assert.deepEqual(result.overflow, []);
});

test('promotes only a selected overflow preset when the disclosure collapses', () => {
  assert.equal(typeof getSlotValueOnCollapse, 'function');

  const { overflow } = getPresetSections(options, 'four');
  assert.equal(getSlotValueOnCollapse('six', overflow), 'six');
  assert.equal(getSlotValueOnCollapse('two', overflow), undefined);
  assert.equal(getSlotValueOnCollapse(undefined, overflow), undefined);
});
