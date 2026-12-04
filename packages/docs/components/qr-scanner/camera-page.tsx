'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Spinner } from '@heroui/react';
import { gsap } from 'gsap';
import { Camera, ChevronLeft, Flashlight, FlashlightOff, Images, Pause, Play, RotateCcw, ScanLine, ShieldCheck, SwitchCamera } from 'lucide-react';
import { formatDuration, findClipboardImage, isEditableClipboardTarget } from '../qrcode-playground/interaction-utils';
import { CodePicker } from './code-picker';
import { useScannerSession, type ScanCapture } from './scanner-session';
import { useCameraScanner } from './use-camera-scanner';

export function CameraPage() {
  const router = useRouter();
  const { capture, setCapture, selectResult } = useScannerSession();
  const [isPaused, setIsPaused] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLElement>(null);
  const navigatingRef = useRef(false);
  const frozen = capture && capture.results.length > 1 ? capture : null;
  const isFrozen = Boolean(frozen);

  const openResult = useCallback((frame: ScanCapture, index: number) => {
    if (navigatingRef.current) return;
    navigatingRef.current = true;
    selectResult(frame, index);
    router.push('/scan/result/');
  }, [router, selectResult]);

  const handleCapture = useCallback((frame: ScanCapture) => {
    setCapture(frame);
    if (frame.results.length === 1) openResult(frame, 0);
  }, [openResult, setCapture]);

  const { videoRef, viewfinderRef, ...scanner } = useCameraScanner({ enabled: !frozen && !isPaused, onCapture: handleCapture });
  const { scanFile } = scanner;
  const isBusy = scanner.isReadingImage;
  const isScanning = !frozen && !isPaused && scanner.isVideoReady && !scanner.error && scanner.isVisible;
  const statusText = frozen ? `发现 ${frozen.results.length} 个二维码`
    : isBusy ? '正在识别图片'
    : isPaused || !scanner.isVisible ? '扫描已暂停'
    : scanner.error ? '相机暂不可用'
    : !scanner.isModuleReady ? '正在加载识别模块'
    : scanner.status === 'starting' ? '正在开启相机'
    : '正在自动识别';

  useEffect(() => {
    navigatingRef.current = false;
    router.prefetch('/scan/result/');
  }, [router]);

  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      if (frozen || isPaused || isBusy || isEditableClipboardTarget(event.target as HTMLElement)) return;
      const image = findClipboardImage(event.clipboardData);
      if (!image) return;
      event.preventDefault();
      void scanFile(image);
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [frozen, isPaused, isBusy, scanFile]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const media = gsap.matchMedia(root);
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(root.querySelectorAll('[data-scanner-feedback]'), { opacity: 0, y: 6 }, {
        opacity: 1, y: 0, duration: 0.2, ease: 'power2.out', clearProps: 'opacity,transform',
      });
    });
    return () => media.revert();
  }, [isFrozen, isPaused]);

  const resume = () => {
    setCapture(null);
    setIsPaused(false);
  };

  return (
    <main ref={rootRef} aria-label="全屏扫码相机" className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-black">
      <header className="relative z-10 flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-black pb-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))]">
        <Button aria-label="关闭相机，返回主页" className="size-12 min-h-12 min-w-12 touch-manipulation select-none rounded-full text-white" isIconOnly variant="ghost" onPress={() => router.push('/')}>
          <ChevronLeft aria-hidden size={24} />
        </Button>
        <h1 className="min-w-0 text-base font-medium">扫一扫</h1>
        <Button
          aria-label={isPaused ? '继续扫描' : '暂停扫描'}
          className="size-12 min-h-12 min-w-12 touch-manipulation select-none rounded-full text-white"
          isDisabled={Boolean(frozen) || isBusy || Boolean(scanner.error)}
          isIconOnly
          variant="ghost"
          onPress={() => setIsPaused((paused) => !paused)}
        >
          {isPaused ? <Play aria-hidden size={20} /> : <Pause aria-hidden size={20} />}
        </Button>
      </header>

      <div ref={viewfinderRef} className="relative isolate min-h-0 flex-1 overflow-hidden bg-black" data-camera-viewfinder>
        <video ref={videoRef} aria-label="相机实时取景画面" autoPlay className="absolute inset-0 h-full w-full object-cover" muted playsInline />
        {frozen ? <CodePicker capture={frozen} onSelect={(index) => openResult(frozen, index)} /> : null}

        {isScanning && !isBusy ? (
          <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative aspect-square w-[min(68vw,42dvh)] max-w-80 rounded-3xl">
              <span className="absolute -left-px -top-px size-8 rounded-tl-2xl border-l-[3px] border-t-[3px] border-white/90" />
              <span className="absolute -right-px -top-px size-8 rounded-tr-2xl border-r-[3px] border-t-[3px] border-white/90" />
              <span className="absolute -bottom-px -left-px size-8 rounded-bl-2xl border-b-[3px] border-l-[3px] border-white/90" />
              <span className="absolute -bottom-px -right-px size-8 rounded-br-2xl border-b-[3px] border-r-[3px] border-white/90" />
            </div>
          </div>
        ) : null}

        {!frozen && (!isScanning || isBusy) ? (
          <div className="absolute inset-0 flex items-center justify-center overflow-y-auto overscroll-contain bg-black/80 px-6 py-4">
            <div className="m-auto flex w-full max-w-sm flex-col items-center gap-4 text-center" data-scanner-feedback>
              {scanner.error ? (
                <>
                  <Alert className="w-full min-w-0 text-left" status="warning">
                    <Alert.Indicator><Camera aria-hidden size={20} /></Alert.Indicator>
                    <Alert.Content className="min-w-0">
                      <Alert.Title>无法开启扫描</Alert.Title>
                      <Alert.Description className="wrap-anywhere">{scanner.error}</Alert.Description>
                    </Alert.Content>
                  </Alert>
                  <Button className="min-h-12 touch-manipulation" variant="secondary" onPress={scanner.retry}><RotateCcw aria-hidden size={18} />重新尝试</Button>
                </>
              ) : isPaused ? (
                <>
                  <Pause aria-hidden className="text-white/60" size={32} />
                  <p className="text-sm text-white/75">相机已暂停</p>
                  <Button className="min-h-12 touch-manipulation" variant="secondary" onPress={resume}><Play aria-hidden size={18} />继续扫描</Button>
                </>
              ) : (
                <><Spinner aria-hidden color="current" size="lg" /><p className="text-sm text-white/75">{statusText}</p></>
              )}
            </div>
          </div>
        ) : null}

      </div>

      <footer className="relative z-10 shrink-0 border-t border-white/10 bg-black pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] [@media(max-height:500px)]:pt-2 [@media(max-height:500px)]:pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div aria-atomic aria-live="polite" className="text-center">
          <p className="text-sm font-medium">{statusText}</p>
          <p className="mt-1 text-xs leading-5 text-white/60 [@media(max-height:500px)]:hidden">{frozen ? '选择画面中的标记，或下方对应的二维码' : '对准二维码即可识别，无需拍照'}</p>
        </div>
        {scanner.notice ? <p className="mx-auto mt-2 max-w-sm text-center text-xs leading-5 text-warning" role="status">{scanner.notice}</p> : null}

        {frozen ? (
          <div className="mx-auto mt-3 max-w-2xl" data-scanner-feedback>
            <div aria-label="已识别的二维码" className="flex max-h-40 gap-2 overflow-x-auto overscroll-contain pb-2">
              {frozen.results.map((detail, index) => (
                <Button aria-label={`查看二维码 ${index + 1}：${detail.text.slice(0, 60)}`} className="h-12 min-h-12 w-40 max-w-40 min-w-0 shrink-0 justify-start gap-2 overflow-hidden px-2" key={index} variant="secondary" onPress={() => openResult(frozen, index)}>
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/15 text-xs font-semibold text-success">{index + 1}</span>
                  <span className="truncate text-xs">{detail.text}</span>
                </Button>
              ))}
            </div>
            <Button className="mt-1 min-h-12 w-full touch-manipulation" variant="secondary" onPress={resume}><ScanLine aria-hidden size={18} />继续扫描</Button>
          </div>
        ) : (
          <div className="mx-auto mt-3 grid w-full max-w-sm grid-cols-3 items-start gap-3 [@media(max-height:500px)]:mt-2">
            <Button
              aria-label="从相册选择图片识别"
              className="h-auto min-h-16 w-full min-w-0 touch-manipulation select-none flex-col gap-1.5 rounded-2xl bg-white/10 py-3 text-white data-[hovered=true]:bg-white/15 [@media(max-height:500px)]:min-h-12 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:py-2"
              isDisabled={!scanner.isModuleReady || isBusy}
              variant="secondary"
              onPress={() => fileInputRef.current?.click()}
            ><Images aria-hidden size={22} /><span className="text-xs">相册</span></Button>
            <Button
              aria-label={scanner.torchEnabled ? '关闭手电筒' : '打开手电筒'}
              aria-pressed={scanner.torchEnabled}
              className="h-auto min-h-16 w-full min-w-0 touch-manipulation select-none flex-col gap-1.5 rounded-2xl bg-white/10 py-3 text-white aria-pressed:bg-success/20 aria-pressed:text-success data-[hovered=true]:bg-white/15 [@media(max-height:500px)]:min-h-12 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:py-2"
              isDisabled={!scanner.hasTorch || !isScanning || isBusy}
              isPending={scanner.isTogglingTorch}
              variant="secondary"
              onPress={() => void scanner.toggleTorch()}
            >{scanner.torchEnabled ? <FlashlightOff aria-hidden size={22} /> : <Flashlight aria-hidden size={22} />}<span className="text-xs">手电筒</span></Button>
            <Button
              aria-label="切换前后摄像头"
              className="h-auto min-h-16 w-full min-w-0 touch-manipulation select-none flex-col gap-1.5 rounded-2xl bg-white/10 py-3 text-white data-[hovered=true]:bg-white/15 [@media(max-height:500px)]:min-h-12 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:py-2"
              isDisabled={!scanner.canSwitchCamera || isBusy || isPaused}
              variant="secondary"
              onPress={scanner.switchCamera}
            ><SwitchCamera aria-hidden size={22} /><span className="text-xs">翻转</span></Button>
          </div>
        )}

        <div className="mx-auto mt-3 flex max-w-sm items-center justify-center gap-3 text-[11px] leading-4 text-white/50 [@media(max-height:500px)]:hidden">
          <span className="inline-flex items-center gap-1"><ShieldCheck aria-hidden size={12} />仅在本机识别</span>
          <span aria-live="off">识别耗时 {formatDuration(frozen?.elapsedMs ?? scanner.elapsedMs)}</span>
        </div>
      </footer>
      <input ref={fileInputRef} accept="image/png,image/jpeg,image/webp" aria-label="选择二维码图片" className="hidden" onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void scanFile(file);
      }} type="file" />
    </main>
  );
}
