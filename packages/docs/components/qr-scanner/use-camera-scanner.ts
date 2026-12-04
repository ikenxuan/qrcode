'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyTorch, connectCameraPreview, createCameraSessionController,
  getCameraErrorMessage, getTorchState, getTorchSupport, stopMediaStream,
} from '../qrcode-playground/camera-utils';
import { isSupportedImage, measureDuration } from '../qrcode-playground/interaction-utils';
import type { QRCodeModule, ScanDetailedResult } from '../qrcode-playground/types';
import { getCameraCrop } from './scan-geometry';
import { startScanLoop } from './scan-loop';
import type { ScanCapture } from './scanner-session';

type CameraStatus = 'starting' | 'live' | 'paused' | 'error';

function encodeFrame(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('无法读取相机画面，请重试。')), 'image/jpeg', 0.94);
  });
}

export function useCameraScanner({ enabled, onCapture }: {
  enabled: boolean;
  onCapture: (capture: ScanCapture) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const viewfinderRef = useRef<HTMLDivElement>(null);
  const camera = useRef(createCameraSessionController());
  const sessionIdRef = useRef<number | null>(null);
  const decodeTaskRef = useRef<Promise<ScanDetailedResult> | null>(null);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const imageRequestRef = useRef(0);
  const torchRequestRef = useRef(0);
  const mountedRef = useRef(false);
  const onCaptureRef = useRef(onCapture);
  const [qr, setQr] = useState<QRCodeModule | null>(null);
  const [moduleError, setModuleError] = useState('');
  const [status, setStatus] = useState<CameraStatus>('starting');
  const [cameraError, setCameraError] = useState('');
  const [notice, setNotice] = useState('');
  const [isVideoReady, setIsVideoReady] = useState(false);
  const [isReadingImage, setIsReadingImage] = useState(false);
  const [isTogglingTorch, setIsTogglingTorch] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [attempt, setAttempt] = useState(0);
  const [isVisible, setIsVisible] = useState(true);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);

  useEffect(() => { onCaptureRef.current = onCapture; }, [onCapture]);

  useEffect(() => {
    mountedRef.current = true;
    const controller = camera.current;
    const handleVisibility = () => {
      const visible = document.visibilityState === 'visible';
      if (!visible) {
        stopLoopRef.current?.();
        controller.stop();
        imageRequestRef.current += 1;
        setIsReadingImage(false);
      }
      setIsVisible(visible);
    };
    const handlePageHide = () => {
      stopLoopRef.current?.();
      controller.stop();
      imageRequestRef.current += 1;
      setIsReadingImage(false);
      setIsVisible(false);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handleVisibility);
    handleVisibility();
    return () => {
      mountedRef.current = false;
      stopLoopRef.current?.();
      controller.stop();
      imageRequestRef.current += 1;
      torchRequestRef.current += 1;
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handleVisibility);
    };
  }, []);

  useEffect(() => {
    let active = true;
    import('@ikenxuan/qrcode/browser').then((module) => {
      if (!active) return;
      setQr(module);
      setModuleError('');
    }).catch((reason: unknown) => {
      if (active) setModuleError(reason instanceof Error ? reason.message : '识别模块加载失败，请重试。');
    });
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    if (!enabled || !isVisible || isReadingImage) return;
    const controller = camera.current;
    const session = controller.begin();
    sessionIdRef.current = session;
    let disconnect: (() => void) | undefined;
    const current = () => controller.isCurrent(session);
    const fail = (reason: unknown) => {
      if (!current()) return;
      stopLoopRef.current?.();
      controller.stop(session);
      setCameraError(getCameraErrorMessage(reason));
      setStatus('error');
      setIsVideoReady(false);
      setHasTorch(false);
      setTorchEnabled(false);
    };

    const open = async () => {
      if (!current()) return;
      setStatus('starting');
      setCameraError('');
      setNotice('');
      setIsVideoReady(false);
      setHasTorch(false);
      setTorchEnabled(false);
      setIsTogglingTorch(false);
      setCanSwitchCamera(false);
      torchRequestRef.current += 1;
      if (!window.isSecureContext) {
        fail(new Error('请通过 HTTPS 或 localhost 打开页面，以允许使用摄像头。'));
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        fail(new Error('此浏览器无法访问摄像头，可以使用下方的相册识别。'));
        return;
      }
      let pending: MediaStream | null = null;
      try {
        pending = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        if (!controller.attach(session, pending)) return;
        const stream = pending;
        pending = null;
        const track = stream.getVideoTracks()[0];
        const video = videoRef.current;
        if (!track || !video) throw new Error('没有可用的相机画面，请重试。');
        setHasTorch(getTorchSupport(track));
        setTorchEnabled(getTorchState(track));
        disconnect = connectCameraPreview(video, stream, {
          onReadyChange: (ready) => {
            if (!current()) return;
            setIsVideoReady(ready);
            setStatus(ready ? 'live' : 'starting');
          },
          onError: fail,
        });
        void navigator.mediaDevices.enumerateDevices?.().then((devices) => {
          if (current()) setCanSwitchCamera(devices.filter((device) => device.kind === 'videoinput').length > 1);
        }).catch(() => { /* Optional camera discovery must not interrupt scanning. */ });
      }
      catch (reason) {
        stopMediaStream(pending);
        fail(reason);
      }
    };

    queueMicrotask(() => { void open(); });
    return () => {
      stopLoopRef.current?.();
      disconnect?.();
      controller.stop(session);
      torchRequestRef.current += 1;
    };
  }, [enabled, isVisible, isReadingImage, facing, attempt]);

  useEffect(() => {
    if (!enabled || !isVisible || isReadingImage || !isVideoReady || !qr || moduleError || cameraError) return;
    const session = sessionIdRef.current;
    if (session === null || !camera.current.isCurrent(session)) return;
    let active = true;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: false });
    const valid = () => active && camera.current.isCurrent(session) && document.visibilityState === 'visible';

    const stop = startScanLoop<ScanCapture>({
      score: (capture) => capture.results.length,
      async scan() {
        const video = videoRef.current;
        const viewfinder = viewfinderRef.current;
        if (!valid() || !video || !viewfinder || !context || video.readyState < 2 || decodeTaskRef.current) return null;
        const crop = getCameraCrop(
          { width: video.videoWidth, height: video.videoHeight },
          { width: viewfinder.clientWidth, height: viewfinder.clientHeight },
        );
        if (!crop) return null;
        canvas.width = crop.width;
        canvas.height = crop.height;
        context.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, canvas.width, canvas.height);
        const started = performance.now();
        const blob = await encodeFrame(canvas);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        if (!valid()) return null;
        const task = qr.scanDetailed(bytes);
        decodeTaskRef.current = task;
        let results: ScanDetailedResult;
        try { results = await task; }
        finally { if (decodeTaskRef.current === task) decodeTaskRef.current = null; }
        if (!valid()) return null;
        const elapsed = measureDuration(started, performance.now());
        setElapsedMs(elapsed);
        if (results.length === 0) return null;
        return {
          image: canvas.toDataURL('image/jpeg', 0.94),
          width: canvas.width,
          height: canvas.height,
          elapsedMs: elapsed,
          results,
          source: 'camera',
        };
      },
      onResult(frame) {
        if (!valid()) return;
        camera.current.stop(session);
        setStatus('paused');
        setTorchEnabled(false);
        onCaptureRef.current(frame);
      },
      onError(reason) {
        if (!valid()) return;
        camera.current.stop(session);
        setStatus('error');
        setCameraError(reason instanceof Error ? reason.message : '识别失败，请重试。');
      },
    });
    stopLoopRef.current = stop;
    return () => {
      active = false;
      stop();
      if (stopLoopRef.current === stop) stopLoopRef.current = null;
    };
  }, [enabled, isVisible, isReadingImage, isVideoReady, qr, moduleError, cameraError, attempt]);

  const toggleTorch = async () => {
    const session = sessionIdRef.current;
    if (session === null || !enabled || !hasTorch || isTogglingTorch) return;
    const stream = camera.current.getStream(session);
    const track = stream?.getVideoTracks()[0];
    if (!track) return;
    const request = ++torchRequestRef.current;
    setIsTogglingTorch(true);
    try {
      const next = await applyTorch(track, !torchEnabled);
      if (camera.current.isCurrent(session) && request === torchRequestRef.current) setTorchEnabled(next);
    }
    catch (reason) {
      if (camera.current.isCurrent(session) && request === torchRequestRef.current) {
        setNotice(reason instanceof Error ? reason.message : '手电筒暂不可用');
      }
    }
    finally {
      if (mountedRef.current && request === torchRequestRef.current) setIsTogglingTorch(false);
    }
  };

  const scanFile = useCallback(async (file: File) => {
    if (!qr || isReadingImage) return;
    if (!isSupportedImage(file)) {
      setNotice('请选择 PNG、JPEG 或 WebP 图片。');
      return;
    }
    const request = ++imageRequestRef.current;
    const valid = () => mountedRef.current && imageRequestRef.current === request && document.visibilityState === 'visible';
    stopLoopRef.current?.();
    camera.current.stop();
    setIsReadingImage(true);
    setNotice('');
    const source = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = source;
      await image.decode();
      if (!valid()) return;
      const scale = Math.min(1, 1920 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('无法读取这张图片');
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await encodeFrame(canvas);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      await decodeTaskRef.current?.catch(() => {});
      if (!valid()) return;
      const started = performance.now();
      const task = qr.scanDetailed(bytes);
      decodeTaskRef.current = task;
      let results: ScanDetailedResult;
      try { results = await task; }
      finally { if (decodeTaskRef.current === task) decodeTaskRef.current = null; }
      if (!valid()) return;
      const elapsed = measureDuration(started, performance.now());
      setElapsedMs(elapsed);
      if (!results.length) {
        setNotice('图片中未识别到二维码，请换一张清晰图片。');
        return;
      }
      onCaptureRef.current({ image: canvas.toDataURL('image/jpeg', 0.94), width: canvas.width, height: canvas.height, results, elapsedMs: elapsed, source: 'image' });
    }
    catch (reason) {
      if (valid()) setNotice(reason instanceof Error ? reason.message : '图片识别失败，请重试。');
    }
    finally {
      URL.revokeObjectURL(source);
      if (mountedRef.current && imageRequestRef.current === request) setIsReadingImage(false);
    }
  }, [qr, isReadingImage]);

  return {
    videoRef, viewfinderRef, status, error: cameraError || moduleError, notice,
    isVideoReady, isReadingImage, isModuleReady: Boolean(qr), hasTorch, torchEnabled, isTogglingTorch,
    canSwitchCamera, elapsedMs, isVisible, scanFile, toggleTorch,
    retry: () => { setAttempt((value) => value + 1); },
    switchCamera: () => { setFacing((value) => value === 'environment' ? 'user' : 'environment'); },
  };
}
