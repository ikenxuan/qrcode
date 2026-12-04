import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyTorch,
  connectCameraPreview,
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

class PreviewTrack extends EventTarget {
  readyState = 'live';
  muted = false;

  stop() {
    this.readyState = 'ended';
  }
}

class PreviewVideo extends EventTarget {
  srcObject: MediaProvider | null = null;
  readyState = 0;
  videoWidth = 0;
  videoHeight = 0;
  playResult = Promise.resolve();

  play() { return this.playResult; }
  pause() {}
}

function createPreview() {
  const track = new PreviewTrack();
  const video = new PreviewVideo();
  const stream = {
    getVideoTracks: () => [track],
    getTracks: () => [track],
  } as unknown as MediaStream;
  const readiness: boolean[] = [];
  const errors: unknown[] = [];
  const connect = () => connectCameraPreview(
    video as unknown as HTMLVideoElement,
    stream,
    {
      onReadyChange: (ready: boolean) => { readiness.push(ready); },
      onError: (reason: unknown) => { errors.push(reason); },
    },
  );

  return { video, track, stream, readiness, errors, connect };
}

test('camera preview becomes ready when playback starts without a loadeddata event', async () => {
  const preview = createPreview();
  const disconnect = preview.connect();
  preview.video.readyState = 2;
  preview.video.videoWidth = 1280;
  preview.video.videoHeight = 720;

  await Promise.resolve();

  assert.equal(preview.readiness.at(-1), true);
  assert.deepEqual(preview.errors, []);
  disconnect();
  assert.equal(preview.video.srcObject, null);
});

test('camera preview waits for real frame dimensions and responds to playing and resize events', () => {
  const preview = createPreview();
  const disconnect = preview.connect();
  preview.video.readyState = 2;
  preview.video.dispatchEvent(new Event('loadeddata'));
  assert.equal(preview.readiness.at(-1), false);

  preview.video.videoWidth = 1920;
  preview.video.videoHeight = 1080;
  preview.video.dispatchEvent(new Event('resize'));
  assert.equal(preview.readiness.at(-1), true);

  preview.track.muted = true;
  preview.track.dispatchEvent(new Event('mute'));
  assert.equal(preview.readiness.at(-1), false);
  preview.track.muted = false;
  preview.video.dispatchEvent(new Event('playing'));
  assert.equal(preview.readiness.at(-1), true);
  disconnect();
});

test('camera capture readiness recovers on unmute without another video event', () => {
  const preview = createPreview();
  preview.video.readyState = 2;
  preview.video.videoWidth = 1280;
  preview.video.videoHeight = 720;
  const disconnect = preview.connect();

  preview.track.muted = true;
  preview.track.dispatchEvent(new Event('mute'));
  assert.equal(preview.readiness.at(-1), false);
  preview.track.muted = false;
  preview.track.dispatchEvent(new Event('unmute'));
  assert.equal(preview.readiness.at(-1), true);
  disconnect();
});

test('an already disconnected camera fails before attaching a dead preview', () => {
  const preview = createPreview();
  preview.track.stop();
  const disconnect = preview.connect();

  assert.equal(preview.errors.length, 1);
  assert.match(String(preview.errors[0]), /摄像头/);
  assert.equal(preview.video.srcObject, null);
  assert.equal(preview.readiness.at(-1), false);
  disconnect();
});

test('a disposed playback request cannot report errors into the next preview of the same stream', async () => {
  const preview = createPreview();
  const pendingPlay = Promise.withResolvers<void>();
  preview.video.playResult = pendingPlay.promise;
  const disconnectFirst = preview.connect();
  disconnectFirst();

  preview.video.playResult = Promise.resolve();
  const disconnectSecond = preview.connect();
  preview.video.readyState = 2;
  preview.video.videoWidth = 1280;
  preview.video.videoHeight = 720;
  pendingPlay.reject(new DOMException('Playback interrupted by cleanup', 'AbortError'));
  await new Promise<void>((resolve) => setImmediate(resolve));

  assert.deepEqual(preview.errors, []);
  assert.equal(preview.video.srcObject, preview.stream);
  assert.equal(preview.readiness.at(-1), true);
  disconnectSecond();
});

test('a camera disconnect disables capture and notifies the session only once', () => {
  const preview = createPreview();
  const disconnect = preview.connect();
  preview.track.stop();
  preview.track.dispatchEvent(new Event('ended'));
  preview.track.dispatchEvent(new Event('ended'));

  assert.equal(preview.readiness.at(-1), false);
  assert.equal(preview.errors.length, 1);
  disconnect();
  preview.track.dispatchEvent(new Event('ended'));
  assert.equal(preview.errors.length, 1);
});

for (const failure of ['playback rejection', 'video error'] as const) {
  test(`active ${failure} disables capture and is reported only once`, async () => {
    const preview = createPreview();
    preview.video.readyState = 2;
    preview.video.videoWidth = 1280;
    preview.video.videoHeight = 720;
    const playback = Promise.withResolvers<void>();
    preview.video.playResult = playback.promise;
    const disconnect = preview.connect();
    assert.equal(preview.readiness.at(-1), true);

    if (failure === 'playback rejection') {
      playback.reject(new DOMException('Playback failed', 'NotSupportedError'));
    }
    else {
      preview.video.dispatchEvent(new Event('error'));
      playback.resolve();
    }
    await new Promise<void>((resolve) => setImmediate(resolve));

    assert.equal(preview.readiness.at(-1), false);
    assert.equal(preview.errors.length, 1);
    assert.match(String(preview.errors[0]), failure === 'playback rejection' ? /Playback failed/ : /播放失败/);
    preview.track.stop();
    preview.track.dispatchEvent(new Event('ended'));
    assert.equal(preview.errors.length, 1);
    disconnect();
  });
}
