import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { startScanLoop } from '../components/qr-scanner/scan-loop.ts';

test('continuous scanning never overlaps decodes and continues until a positive frame', async () => {
  let pending = 0;
  let maximum = 0;
  let calls = 0;
  const results: string[] = [];
  let finish!: () => void;
  const done = new Promise<void>((resolve) => { finish = resolve; });
  const stop = startScanLoop({
    intervalMs: 0,
    settleMs: 0,
    maxSettleMs: 0,
    async scan() {
      pending += 1;
      maximum = Math.max(maximum, pending);
      await delay(2);
      pending -= 1;
      calls += 1;
      return calls === 3 ? 'code' : null;
    },
    onResult(value) { results.push(value); finish(); },
    onError(error) { throw error; },
  });
  await done;
  await delay(10);
  stop();
  assert.equal(maximum, 1);
  assert.equal(calls, 3);
  assert.deepEqual(results, ['code']);
});

test('camera settling keeps the fullest positive frame instead of freezing on the first partial hit', async () => {
  const frames = [
    { id: 'first hit', results: ['top code'] },
    { id: 'complete hit', results: ['top code', 'bottom code'] },
    { id: 'latest complete hit', results: ['top code', 'bottom code'] },
  ];
  let calls = 0;
  let finish!: () => void;
  const done = new Promise<void>((resolve) => { finish = resolve; });
  const published: typeof frames = [];
  const stop = startScanLoop({
    intervalMs: 2,
    settleMs: 30,
    maxSettleMs: 100,
    score: (frame) => frame.results.length,
    scan() {
      const frame = frames[calls];
      calls += 1;
      return Promise.resolve(frame ?? null);
    },
    onResult(frame) { published.push(frame); finish(); },
    onError(error) { throw error; },
  });

  await done;
  stop();

  assert.ok(calls >= 3, `expected multiple frames before capture, got ${calls}`);
  assert.deepEqual(published.map(({ id }) => id), ['latest complete hit']);
  assert.equal(published[0]?.results.length, 2);
});

test('a decode that completes after cancellation cannot publish or schedule another frame', async () => {
  let resolveScan!: (value: string) => void;
  const pending = new Promise<string>((resolve) => { resolveScan = resolve; });
  let calls = 0;
  let publications = 0;
  const stop = startScanLoop({
    intervalMs: 0,
    scan() { calls += 1; return pending; },
    onResult() { publications += 1; },
    onError() { publications += 1; },
  });
  stop();
  resolveScan('late code');
  await delay(10);
  assert.equal(calls, 1);
  assert.equal(publications, 0);
});

test('scan errors stop the loop and are reported once', async () => {
  const failure = new Error('worker failed');
  let calls = 0;
  const errors: unknown[] = [];
  const stop = startScanLoop({
    intervalMs: 0,
    async scan() { calls += 1; throw failure; },
    onResult() { assert.fail('unexpected result'); },
    onError(error) { errors.push(error); },
  });
  await delay(10);
  stop();
  assert.equal(calls, 1);
  assert.deepEqual(errors, [failure]);
});
