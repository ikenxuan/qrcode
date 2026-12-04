'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Label, Spinner, Switch } from '@heroui/react';
import { gsap } from 'gsap';
import { Camera, Flashlight, X } from 'lucide-react';
import {
  applyTorch,
  createCameraSessionController,
  getCameraErrorMessage,
  getTorchState,
  getTorchSupport,
  stopMediaStream,
  shouldAutoStartCamera,
} from './camera-utils';
import { measureDuration } from './interaction-utils';
import { ResultBlock } from './shared-controls';
import type { QRCodeModule, ScanDetails } from './types';

interface CameraScanPanelProps {
  qr: QRCodeModule | null;
}

export function CameraScanPanel({ qr }: CameraScanPanelProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraSessionRef = useRef(createCameraSessionController());
  const activeSessionRef = useRef<number | null>(null);
  const scanRequestRef = useRef(0);
  const torchOperationRef = useRef(0);
  const torchBusyRef = useRef(false);
  const startingRef = useRef(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isTogglingTorch, setIsTogglingTorch] = useState(false);
  const [isVideoReady, setIsVideoReady] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraResult, setCameraResult] = useState('打开拍照扫码后，对准二维码即可识别');
  const [recognitionTimeMs, setRecognitionTimeMs] = useState<number | null>(null);

  const stopCamera = useCallback((sessionId?: number, error = '') => {
    if (!cameraSessionRef.current.stop(sessionId)) return;

    activeSessionRef.current = null;
    startingRef.current = false;
    torchBusyRef.current = false;
    torchOperationRef.current += 1;
    scanRequestRef.current += 1;
    setStream(null);
    setIsStarting(false);
    setIsCapturing(false);
    setIsTogglingTorch(false);
    setIsVideoReady(false);
    setHasTorch(false);
    setTorchEnabled(false);
    setCameraError(error);
  }, []);

  useEffect(() => {
    if (!stream) return;

    const sessionId = activeSessionRef.current;
    const video = videoRef.current;
    if (
      sessionId === null
      || !video
      || cameraSessionRef.current.getStream(sessionId) !== stream
    ) {
      return;
    }

    const track = stream.getVideoTracks()[0];
    const handleTrackEnded = () => {
      stopCamera(sessionId, '摄像头连接已中断，请重新开启相机后重试。');
    };

    track?.addEventListener('ended', handleTrackEnded);
    video.srcObject = stream;
    void video.play().catch((reason: unknown) => {
      stopCamera(sessionId, getCameraErrorMessage(reason));
    });

    return () => {
      track?.removeEventListener('ended', handleTrackEnded);
      video.pause();
      video.srcObject = null;
    };
  }, [stream, stopCamera]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') stopCamera();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [stopCamera]);

  useEffect(() => {
    const cameraSession = cameraSessionRef.current;
    return () => {
      cameraSession.stop();
      activeSessionRef.current = null;
      scanRequestRef.current += 1;
      torchOperationRef.current += 1;
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isVideoReady) return;

    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(video, { autoAlpha: 0.78, scale: 0.985 }, {
        autoAlpha: 1,
        scale: 1,
        duration: 0.24,
        ease: 'power2.out',
        clearProps: 'opacity,transform,visibility',
      });
    });
    return () => media.revert();
  }, [isVideoReady]);

  const startCamera = useCallback(async () => {
    if (startingRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('当前浏览器不支持相机访问，请改用上传图片扫码。');
      setCameraResult('相机暂不可用，请切换到图片识别。');
      return;
    }
    if (!window.isSecureContext) {
      setCameraError('浏览器仅允许在 HTTPS 或 localhost 页面中使用摄像头。');
      setCameraResult('相机暂不可用，请通过 HTTPS 或 localhost 访问后重试。');
      return;
    }

    const requestId = cameraSessionRef.current.begin();
    startingRef.current = true;
    setIsStarting(true);
    setCameraError('');
    setRecognitionTimeMs(null);
    setCameraResult('正在等待相机权限…');

    let pendingStream: MediaStream | null = null;

    try {
      pendingStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });

      if (!cameraSessionRef.current.isCurrent(requestId)) {
        stopMediaStream(pendingStream);
        pendingStream = null;
        return;
      }

      const track = pendingStream.getVideoTracks()[0];
      if (!track) throw new Error('没有找到可用的视频摄像头。');

      const supportedTorch = getTorchSupport(track);
      const initialTorchState = supportedTorch && getTorchState(track);
      if (!cameraSessionRef.current.attach(requestId, pendingStream)) {
        pendingStream = null;
        return;
      }

      const activeStream = pendingStream;
      pendingStream = null;
      activeSessionRef.current = requestId;
      setHasTorch(supportedTorch);
      setTorchEnabled(initialTorchState);
      setIsVideoReady(false);
      setStream(activeStream);
      setCameraResult('相机已就绪，请将二维码放入画面后拍照');
    }
    catch (reason) {
      if (pendingStream) stopMediaStream(pendingStream);
      if (cameraSessionRef.current.isCurrent(requestId)) {
        setCameraError(getCameraErrorMessage(reason));
        setCameraResult('相机未能开启，请检查权限后重试，或切换到图片识别。');
      }
    }
    finally {
      if (cameraSessionRef.current.isCurrent(requestId)) {
        startingRef.current = false;
        setIsStarting(false);
      }
    }
  }, []);

  useEffect(() => {
    const coarsePointer = typeof window.matchMedia === 'function'
      && window.matchMedia('(pointer: coarse)').matches;
    // This effect synchronizes an opened camera surface with the browser media permission API.
    let cancelled = false;
    if (shouldAutoStartCamera(coarsePointer)) {
      queueMicrotask(() => {
        if (!cancelled) void startCamera();
      });
    }

    return () => {
      cancelled = true;
    };
  }, [startCamera]);

  const toggleTorch = async () => {
    const sessionId = activeSessionRef.current;
    if (sessionId === null || !hasTorch || torchBusyRef.current) return;

    const activeStream = cameraSessionRef.current.getStream(sessionId);
    const track = activeStream?.getVideoTracks()[0];
    if (!activeStream || !track) return;

    const nextValue = !torchEnabled;
    const operationId = ++torchOperationRef.current;
    torchBusyRef.current = true;
    setIsTogglingTorch(true);
    setCameraError('');

    try {
      const appliedValue = await applyTorch(track, nextValue);
      if (
        !cameraSessionRef.current.isCurrent(sessionId)
        || cameraSessionRef.current.getStream(sessionId) !== activeStream
        || operationId !== torchOperationRef.current
      ) {
        return;
      }
      setTorchEnabled(appliedValue);
    }
    catch (reason) {
      if (
        cameraSessionRef.current.isCurrent(sessionId)
        && operationId === torchOperationRef.current
      ) {
        setCameraError(`无法${nextValue ? '开启' : '关闭'}闪光灯：${getCameraErrorMessage(reason)}`);
      }
    }
    finally {
      if (operationId === torchOperationRef.current) {
        torchBusyRef.current = false;
        setIsTogglingTorch(false);
      }
    }
  };

  const captureAndScan = async () => {
    const video = videoRef.current;
    const sessionId = activeSessionRef.current;
    if (
      !qr
      || !video
      || sessionId === null
      || !isVideoReady
      || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
    ) {
      setCameraResult(qr ? '相机画面尚未准备好，请稍后重试。' : '扫码模块加载中，请稍后重试。');
      return;
    }

    const requestId = ++scanRequestRef.current;
    setIsCapturing(true);
    setCameraError('');
    setRecognitionTimeMs(null);
    setCameraResult('正在拍照并识别…');

    let recognitionStartedAt: number | null = null;

    try {
      const width = video.videoWidth;
      const height = video.videoHeight;
      if (!width || !height) throw new Error('无法读取相机画面，请稍后重试。');

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('无法处理相机画面，请重试。');
      context.drawImage(video, 0, 0, width, height);

      const image = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('拍摄图像失败，请重试。'));
        }, 'image/png');
      });
      const imageBytes = new Uint8Array(await image.arrayBuffer());
      if (
        requestId !== scanRequestRef.current
        || !cameraSessionRef.current.isCurrent(sessionId)
      ) {
        return;
      }

      recognitionStartedAt = performance.now();
      const details: ScanDetails[] = await qr.scanDetailed(imageBytes);
      if (
        requestId !== scanRequestRef.current
        || !cameraSessionRef.current.isCurrent(sessionId)
      ) {
        return;
      }

      setRecognitionTimeMs(measureDuration(recognitionStartedAt, performance.now()));
      setCameraResult(details.length
        ? details.map(({ text }, index) => `${index + 1}. ${text}`).join('\n')
        : '未识别到二维码，请调整距离或光线后再拍一次。');
    }
    catch (reason) {
      if (
        requestId === scanRequestRef.current
        && cameraSessionRef.current.isCurrent(sessionId)
      ) {
        if (recognitionStartedAt !== null) {
          setRecognitionTimeMs(measureDuration(recognitionStartedAt, performance.now()));
        }
        setCameraResult(reason instanceof Error ? reason.message : '拍照扫码失败，请重试。');
      }
    }
    finally {
      if (
        requestId === scanRequestRef.current
        && cameraSessionRef.current.isCurrent(sessionId)
      ) {
        setIsCapturing(false);
      }
    }
  };

  return (
    <Card className="min-w-0 gap-4 border-0 bg-transparent p-0 shadow-none">
      <Card.Header className="flex-col items-start gap-3 px-0 pt-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="grid min-w-0 gap-1">
          <Card.Title className="flex items-center gap-2 text-lg">
            <Camera aria-hidden className="text-rust" size={16} />
            拍照扫码
          </Card.Title>
          <Card.Description>对准二维码，拍照读取内容。</Card.Description>
        </div>
        {stream ? (
          <Button size="sm" variant="secondary" onPress={() => stopCamera()}>
            <X aria-hidden />
            关闭相机
          </Button>
        ) : (
          <Button
            className="min-h-11"
            size="sm"
            variant={isStarting ? 'secondary' : 'primary'}
            onPress={() => {
              if (isStarting) stopCamera();
              else void startCamera();
            }}
          >
            {isStarting ? <X aria-hidden /> : <Camera aria-hidden />}
            {isStarting ? '取消开启' : cameraError ? '重试相机' : '开启相机'}
          </Button>
        )}
      </Card.Header>

      <Card.Content className="grid gap-4 px-0 pb-0">
        {stream ? (
          <div className="relative mx-auto aspect-[4/3] max-h-[44dvh] w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-black shadow-lg">
            <video
              ref={videoRef}
              aria-label="相机实时取景画面"
              autoPlay
              className="h-full w-full object-cover"
              muted
              onLoadedData={() => {
                if (videoRef.current?.srcObject === stream) setIsVideoReady(true);
              }}
              playsInline
            />
            <span className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-xs font-medium text-white">
              <span className={`size-1.5 rounded-full ${isVideoReady ? 'bg-green-400' : 'bg-amber-300'}`} />
              {isVideoReady ? '实时画面' : '正在准备画面…'}
            </span>
          </div>
        ) : (
          <div className="grid min-h-56 place-items-center rounded-2xl border border-dashed border-border bg-surface-secondary/60 px-6 text-center text-sm text-muted">
            <span className="grid justify-items-center gap-3">
              {isStarting ? <Spinner size="lg" /> : <Camera aria-hidden className="size-8 text-rust" strokeWidth={1.5} />}
              {isStarting ? '请在浏览器提示中允许使用摄像头…' : '允许相机权限后，对准二维码即可拍照识别'}
            </span>
          </div>
        )}

        <div className="grid gap-2 sm:flex sm:flex-wrap">
          {stream ? (
            <Button
              className="min-h-12 w-full sm:w-auto"
              isDisabled={!qr || isCapturing || !isVideoReady}
              onPress={() => void captureAndScan()}
            >
              {isCapturing ? <Spinner aria-hidden size="sm" /> : <Camera aria-hidden />}
              {isCapturing ? '识别中…' : qr ? '拍照识别' : '扫码模块加载中…'}
            </Button>
          ) : null}
          {hasTorch ? (
            <Switch
              aria-label="相机闪光灯"
              className="min-h-12 w-full justify-between rounded-xl border border-border bg-surface px-4 py-2 sm:w-auto sm:min-w-48"
              isDisabled={isCapturing || isTogglingTorch}
              isSelected={torchEnabled}
              onChange={() => void toggleTorch()}
            >
              <Switch.Content className="flex w-full flex-row-reverse items-center justify-between gap-3">
                <Switch.Control><Switch.Thumb /></Switch.Control>
                <span className="grid gap-0.5 text-left">
                  <Label className="flex items-center gap-2 text-sm font-medium"><Flashlight aria-hidden size={15} />闪光灯</Label>
                  <span className="text-xs text-muted">{isTogglingTorch ? '正在切换…' : torchEnabled ? '已开启' : '关闭'}</span>
                </span>
              </Switch.Content>
            </Switch>
          ) : null}
        </div>

        {cameraError ? (
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content><Alert.Title>相机暂不可用</Alert.Title><Alert.Description>{cameraError}</Alert.Description></Alert.Content>
          </Alert>
        ) : null}
        <div aria-atomic="true" aria-live="polite">
          <ResultBlock durationMs={recognitionTimeMs} durationLabel="识别耗时" label="相机扫码结果" value={cameraResult} />
        </div>
      </Card.Content>
    </Card>
  );
}
