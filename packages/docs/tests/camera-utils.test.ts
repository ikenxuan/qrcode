import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyTorch,
  createCameraSessionController,
  getCameraErrorMessage,
  supportsTorch,
  shouldAutoStartCamera,
} from '../components/qrcode-playground/camera-utils.ts';

function createStream() {
  const tracks = [{ stopped: 0, stop() { this.stopped += 1; } }];
  const stream = {
    getTracks: () => tracks,
    getVideoTracks: () => [],
  } as unknown as MediaStream;

  return { stream, tracks };
}

test('only exposes a torch toggle when both on and off are supported', () => {
  assert.equal(supportsTorch(undefined), false);
  assert.equal(supportsTorch({}), false);
  assert.equal(supportsTorch({ torch: [false] }), false);
  assert.equal(supportsTorch({ torch: [true] }), false);
  assert.equal(supportsTorch({ torch: [true, false] }), true);
  assert.equal(supportsTorch({ torch: true }), true);
  assert.equal(supportsTorch({ torch: false }), false);
});

test('stopping a pending camera request stops its late stream instead of activating it', () => {
  const camera = createCameraSessionController();
  const request = camera.begin();
  camera.stop();
  const { stream, tracks } = createStream();

  assert.equal(camera.attach(request, stream), false);
  assert.equal(tracks[0].stopped, 1);
  assert.equal(camera.getStream(request), null);
});

test('a new camera request releases the previous stream and stale callbacks cannot stop the new one', () => {
  const camera = createCameraSessionController();
  const firstRequest = camera.begin();
  const first = createStream();
  assert.equal(camera.attach(firstRequest, first.stream), true);

  const secondRequest = camera.begin();
  const second = createStream();
  assert.equal(first.tracks[0].stopped, 1);
  assert.equal(camera.attach(secondRequest, second.stream), true);
  assert.equal(camera.stop(firstRequest), false);
  assert.equal(second.tracks[0].stopped, 0);
  assert.equal(camera.stop(secondRequest), true);
  assert.equal(second.tracks[0].stopped, 1);
});

test('torch state is verified when the track reports a setting and remains usable without readback', async () => {
  let constraints: MediaTrackConstraints | undefined;
  const track = {
    async applyConstraints(value: MediaTrackConstraints) { constraints = value; },
    getSettings: () => ({ torch: true }),
  } as unknown as MediaStreamTrack;

  assert.equal(await applyTorch(track, true), true);
  const appliedTorchConstraint = constraints?.advanced?.[0] as unknown as { torch?: boolean } | undefined;
  assert.equal(appliedTorchConstraint?.torch, true);
  await assert.rejects(() => applyTorch({
    async applyConstraints() {},
    getSettings: () => ({ torch: false }),
  } as unknown as MediaStreamTrack, true), /闪光灯/);
  assert.equal(await applyTorch({ async applyConstraints() {} } as unknown as MediaStreamTrack, false), false);
});

test('camera permission and missing-device errors explain next steps', () => {
  assert.match(getCameraErrorMessage({ name: 'NotAllowedError' }), /权限/);
  assert.match(getCameraErrorMessage({ name: 'NotFoundError' }), /未找到/);
  assert.match(getCameraErrorMessage(new Error('device busy')), /device busy/);
});


test('camera opens immediately only for coarse-pointer devices', () => {
  assert.equal(shouldAutoStartCamera(true), true);
  assert.equal(shouldAutoStartCamera(false), false);
});
