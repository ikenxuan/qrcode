'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { gsap } from 'gsap';
import { Button, Card, Tabs, toast } from '@heroui/react';
import { useMediaQuery } from 'fumadocs-core/utils/use-media-query';
import { ArrowRight, ScanLine, SlidersHorizontal } from 'lucide-react';
import { createAnnotatedImage } from './annotate';
import { ScanDialog } from './scan-dialog';
import { buildCodeSamples } from './code-samples';
import { defaultPlaygroundState, fileExtensions, mimeTypes } from './constants';
import { HomeHero } from './home-hero';
import { buildDyOptions, buildQRCodeOptions } from './options';
import { PlaygroundControls } from './playground-controls';
import { CodeSamplePanel } from './code-sample-panel';
import { PreviewPanel, UploadScanPanel } from './preview-panels';
import type { CodeSample, CodeSampleKey, LogoState, QRCodeModule, ScanDetails } from './types';
import { base64ByteLength, revokeObjectUrl } from './utils';
import { findClipboardImage, isEditableClipboardTarget, isSupportedImage, measureDuration } from './interaction-utils';

export { HomeHero };

export const QRCodePlayground = () => {
  const router = useRouter();
  const workspaceRef = useRef<HTMLElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const centerInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef('');
  const uploadPreviewUrlRef = useRef('');
  const renderVersionRef = useRef(0);
  const hasRenderedOnceRef = useRef(false);
  const currentScanVersionRef = useRef(0);
  const uploadScanVersionRef = useRef(0);
  const pendingUploadFileRef = useRef<File | null>(null);
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit');
  const isWideWorkspace = useMediaQuery('(min-width: 1024px)') === true;
  const [isScanDialogOpen, setIsScanDialogOpen] = useState(false);
  const [scanMode, setScanMode] = useState<'camera' | 'upload'>('camera');
  const [qr, setQr] = useState<QRCodeModule | null>(null);
  const [state, setState] = useState(defaultPlaygroundState);
  const [logo, setLogo] = useState<LogoState>({ bytes: null, name: '', previewUrl: '' });
  const [centerImage, setCenterImage] = useState<LogoState>({
    bytes: null,
    name: '',
    previewUrl: '',
  });
  const [previewUrl, setPreviewUrl] = useState('');
  const [byteLength, setByteLength] = useState(0);
  const [isRendering, setIsRendering] = useState(false);
  const [generationTimeMs, setGenerationTimeMs] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [scanResult, setScanResult] = useState('尚未扫描');
  const [scanTimeMs, setScanTimeMs] = useState<number | null>(null);
  const [uploadResult, setUploadResult] = useState('等待上传图片');
  const [uploadScanTimeMs, setUploadScanTimeMs] = useState<number | null>(null);
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState('');
  const [uploadDetails, setUploadDetails] = useState<ScanDetails[] | null>(null);
  const [selectedCodeKey, setSelectedCodeKey] = useState<CodeSampleKey>('node');
  const [copiedCodeKey, setCopiedCodeKey] = useState<CodeSampleKey | ''>('');

  const hasLogo = logo.bytes !== null;
  const hasCenterImage = centerImage.bytes !== null;
  const isDy = state.codeType === 'dy';
  const qrOptions = useMemo(() => buildQRCodeOptions(state, logo.bytes), [logo.bytes, state]);
  const dyOptions = useMemo(
    () => buildDyOptions(state, logo.bytes, centerImage.bytes),
    [centerImage.bytes, logo.bytes, state],
  );
  const outputFormat = state.format;
  const codeSamples = useMemo(
    () => buildCodeSamples(state, hasLogo, hasCenterImage),
    [hasCenterImage, hasLogo, state],
  );
  const selectedSample = codeSamples.find((sample) => sample.key === selectedCodeKey) ?? codeSamples[0];
  const mimeType = mimeTypes[outputFormat];

  useEffect(() => {
    const root = workspaceRef.current;
    if (!root) return;

    const media = gsap.matchMedia(root);
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(
        root.querySelector('[data-workspace-enter]'),
        { autoAlpha: 0, y: 8 },
        { autoAlpha: 1, y: 0, duration: 0.42, ease: 'power2.out', clearProps: 'opacity,visibility,transform' },
      );
    });

    return () => media.revert();
  }, []);

  useEffect(() => {
    let active = true;

    import('@ikenxuan/qrcode/browser')
      .then((module) => {
        if (active) setQr(module);
      })
      .catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : '加载二维码模块失败');
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!qr) return;

    const renderVersion = ++renderVersionRef.current;
    let cancelled = false;
    let nextUrl = '';
    let committed = false;
    const render = async () => {
      setGenerationTimeMs(null);
      setIsRendering(true);
      setError('');
      const startedAt = performance.now();
      try {
        let nextByteLength = 0;

        if (isDy) {
          if (state.format === 'svg') {
            const svg = await qr.generateDySvg(dyOptions);
            nextUrl = URL.createObjectURL(new Blob([svg], { type: mimeType }));
            nextByteLength = new TextEncoder().encode(svg).length;
          }
          else if (state.encoding === 'base64') {
            const image = await qr.generateDy(dyOptions, state.format, 'base64');
            nextUrl = `data:${mimeType};base64,${image}`;
            nextByteLength = base64ByteLength(image);
          }
          else {
            const image = await qr.generateDy(dyOptions, state.format, 'binary');
            nextUrl = URL.createObjectURL(new Blob([image], { type: mimeType }));
            nextByteLength = image.length;
          }
        }
        else if (state.format === 'svg') {
          const svg = await qr.generateSvg(qrOptions);
          nextUrl = URL.createObjectURL(new Blob([svg], { type: mimeType }));
          nextByteLength = new TextEncoder().encode(svg).length;
        }
        else if (state.encoding === 'base64') {
          const image = await qr.generate(qrOptions, state.format, 'base64');
          nextUrl = `data:${mimeType};base64,${image}`;
          nextByteLength = base64ByteLength(image);
        }
        else {
          const image = await qr.generate(qrOptions, state.format, 'binary');
          nextUrl = URL.createObjectURL(new Blob([image], { type: mimeType }));
          nextByteLength = image.length;
        }

        if (cancelled || renderVersion !== renderVersionRef.current) {
          revokeObjectUrl(nextUrl);
          return;
        }

        setByteLength(nextByteLength);
        previewUrlRef.current = nextUrl;
        committed = true;
        hasRenderedOnceRef.current = true;
        setPreviewUrl((current) => {
          revokeObjectUrl(current);
          return nextUrl;
        });
      }
      catch (reason) {
        if (!cancelled && renderVersion === renderVersionRef.current) {
          setError(reason instanceof Error ? reason.message : '生成失败');
        }
      }
      finally {
        if (!cancelled && renderVersion === renderVersionRef.current) {
          setGenerationTimeMs(measureDuration(startedAt, performance.now()));
          setIsRendering(false);
        }
      }
    };

    const renderDelay = window.setTimeout(() => {
      void render();
    }, hasRenderedOnceRef.current ? 32 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(renderDelay);
      if (!committed) revokeObjectUrl(nextUrl);
    };
  }, [dyOptions, isDy, mimeType, qr, qrOptions, state.encoding, state.format]);

  useEffect(() => {
    return () => {
      revokeObjectUrl(previewUrlRef.current);
      revokeObjectUrl(uploadPreviewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      revokeObjectUrl(logo.previewUrl);
    };
  }, [logo.previewUrl]);

  useEffect(() => {
    return () => {
      revokeObjectUrl(centerImage.previewUrl);
    };
  }, [centerImage.previewUrl]);

  const scanCurrent = async () => {
    if (!qr) return;

    setScanResult('扫描中...');
    setScanTimeMs(null);

    const scanVersion = ++currentScanVersionRef.current;
    let recognitionStartedAt: number | null = null;

    try {
      const image = isDy
        ? await qr.generateDy(dyOptions, 'png', 'binary')
        : await qr.generate(qrOptions, 'png', 'binary');
      recognitionStartedAt = performance.now();
      const result = await qr.scan(image);
      if (scanVersion === currentScanVersionRef.current) {
        setScanTimeMs(measureDuration(recognitionStartedAt, performance.now()));
        setScanResult(result.length ? result.map((text, index) => (index + 1) + '. ' + text).join('\n') : '未识别到二维码');
      }
    }
    catch (reason) {
      if (scanVersion === currentScanVersionRef.current) {
        if (recognitionStartedAt !== null) {
          setScanTimeMs(measureDuration(recognitionStartedAt, performance.now()));
        }
        setScanResult(reason instanceof Error ? reason.message : '扫描失败');
      }
    }
  };

  const scanUpload = useCallback(async (file: File | undefined) => {
    if (!file) return;

    const preview = URL.createObjectURL(file);
    uploadPreviewUrlRef.current = preview;
    setUploadPreviewUrl((current) => {
      revokeObjectUrl(current);
      return preview;
    });
    setUploadDetails(null);
    setUploadScanTimeMs(null);

    if (!qr) {
      pendingUploadFileRef.current = file;
      setUploadResult('扫码模块加载中...');
      return;
    }

    pendingUploadFileRef.current = null;
    setUploadResult('扫描中...');

    const scanVersion = ++uploadScanVersionRef.current;
    let recognitionStartedAt: number | null = null;

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      recognitionStartedAt = performance.now();
      const results = await qr.scanDetailed(bytes);
      if (scanVersion !== uploadScanVersionRef.current) return;

      setUploadScanTimeMs(measureDuration(recognitionStartedAt, performance.now()));
      setUploadDetails(results);
      setUploadResult(results.length ? results.map(({ text }, index) => (index + 1) + '. ' + text).join('\n') : '未识别到二维码');

      if (results.length) {
        try {
          const annotated = await createAnnotatedImage(preview, results);
          if (scanVersion !== uploadScanVersionRef.current) {
            revokeObjectUrl(annotated);
            return;
          }

          // 用画好定位框的新图片替换原图，新标签页打开时也能看到标注。
          uploadPreviewUrlRef.current = annotated;
          setUploadPreviewUrl((current) => {
            revokeObjectUrl(current);
            return annotated;
          });
          setUploadDetails(null);
        }
        catch {
          // 生成标注图失败时保留原图和临时 SVG 覆盖层。
        }
      }
    }
    catch (reason) {
      if (scanVersion === uploadScanVersionRef.current) {
        if (recognitionStartedAt !== null) {
          setUploadScanTimeMs(measureDuration(recognitionStartedAt, performance.now()));
        }
        setUploadDetails(null);
        setUploadResult(reason instanceof Error ? reason.message : '扫描失败');
      }
    }
  }, [qr]);

  useEffect(() => {
    const pendingFile = pendingUploadFileRef.current;
    if (!qr || !pendingFile) return;
    pendingUploadFileRef.current = null;
    void scanUpload(pendingFile);
  }, [qr, scanUpload]);

  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      if (isEditableClipboardTarget(event.target as { tagName?: string; isContentEditable?: boolean } | null)) return;
      const imageFile = findClipboardImage(event.clipboardData);
      if (!imageFile) return;

      event.preventDefault();
      if (!isSupportedImage(imageFile)) {
        toast.danger('不支持的图片格式', {
          description: '目前仅支持 PNG、JPEG、WebP 图片。',
        });
        return;
      }

      setScanMode('upload');
      setIsScanDialogOpen(true);
      void scanUpload(imageFile);
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [scanUpload]);

  const pickLogo = async (file: File | undefined) => {
    if (!file) return;

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const preview = URL.createObjectURL(file);

      setLogo((current) => {
        revokeObjectUrl(current.previewUrl);
        return { bytes, name: file.name, previewUrl: preview };
      });
    }
    catch (reason) {
      setError(reason instanceof Error ? reason.message : '读取 Logo 失败');
    }
  };

  const removeLogo = () => {
    setLogo((current) => {
      revokeObjectUrl(current.previewUrl);
      return { bytes: null, name: '', previewUrl: '' };
    });
  };

  const pickCenterImage = async (file: File | undefined) => {
    if (!file) return;

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const preview = URL.createObjectURL(file);

      setCenterImage((current) => {
        revokeObjectUrl(current.previewUrl);
        return { bytes, name: file.name, previewUrl: preview };
      });
    }
    catch (reason) {
      setError(reason instanceof Error ? reason.message : '读取中心图片失败');
    }
  };

  const removeCenterImage = () => {
    setCenterImage((current) => {
      revokeObjectUrl(current.previewUrl);
      return { bytes: null, name: '', previewUrl: '' };
    });
  };

  const downloadPreview = () => {
    if (!previewUrl) return;

    const anchor = document.createElement('a');
    anchor.href = previewUrl;
    anchor.download = `ikenxuan-${isDy ? 'douyin' : 'qrcode'}.${fileExtensions[state.format]}`;
    anchor.click();
  };

  const copySample = async (sample: CodeSample) => {
    try {
      await navigator.clipboard.writeText(sample.code);
      setCopiedCodeKey(sample.key);
      toast.success(`${sample.label} 示例已复制`, {
        description: '代码会跟随当前工作台配置同步更新。',
      });
    }
    catch {
      setCopiedCodeKey('');
      toast.danger('复制失败', {
        description: '浏览器没有授予剪贴板写入权限。',
      });
    }
  };

  const editorControls = (
    <PlaygroundControls
      centerImageInputRef={centerInputRef}
      centerImageName={centerImage.name}
      centerImagePreviewUrl={centerImage.previewUrl}
      hasCenterImage={hasCenterImage}
      hasLogo={hasLogo}
      logoInputRef={logoInputRef}
      logoName={logo.name}
      logoPreviewUrl={logo.previewUrl}
      setState={setState}
      state={state}
      onPickCenterImage={(file) => void pickCenterImage(file)}
      onPickLogo={(file) => void pickLogo(file)}
      onRemoveCenterImage={removeCenterImage}
      onRemoveLogo={removeLogo}
    />
  );

  const previewContent = (
    <PreviewPanel
      byteLength={byteLength}
      generationTimeMs={generationTimeMs}
      copied={copiedCodeKey === selectedSample.key}
      error={error}
      format={outputFormat}
      isDy={isDy}
      isRendering={isRendering}
      previewUrl={previewUrl}
      scanResult={scanResult}
      scanTimeMs={scanTimeMs}
      size={isDy ? state.dySize : state.size}
      onCopyCode={() => void copySample(selectedSample)}
      onDownload={downloadPreview}
      onFormatChange={(format) => setState((current) => ({ ...current, format }))}
      onScanCurrent={() => void scanCurrent()}
    />
  );

  return (
    <section ref={workspaceRef} className="mx-auto w-full max-w-7xl min-w-0 px-4 pb-8 sm:px-6">
      <Card className="min-w-0 gap-0 overflow-hidden rounded-2xl border border-border/70 bg-surface p-0 shadow-sm" data-workspace-enter>
        <Card.Header className="grid w-full grid-cols-1 items-center gap-2 border-b border-separator px-3 py-3 sm:flex sm:min-h-16 sm:flex-row sm:flex-wrap sm:justify-between sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2"><SlidersHorizontal aria-hidden size={16} className="shrink-0 text-rust" /><Card.Title className="whitespace-nowrap text-sm font-semibold">创作工作台</Card.Title></div>
            <Button
              aria-label="打开扫码工具"
              className="min-h-11 shrink-0 md:hidden"
              size="sm"
              variant="tertiary"
              onPress={() => router.push('/scan/')}
            >
              <ScanLine aria-hidden size={16} />扫一扫
            </Button>
          </div>
          <Card.Description className="hidden text-xs sm:block">每一次调整，实时呈现</Card.Description>
        </Card.Header>
        <Card.Content className="grid min-w-0 gap-0 p-0">
          {isWideWorkspace ? (
            <div className="grid min-w-0 items-stretch lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
              <div className="min-w-0 p-3 sm:p-7 lg:p-8">{editorControls}</div>
              <div className="min-w-0 border-t border-separator bg-surface-secondary/45 p-3 sm:p-7 lg:border-l lg:border-t-0 lg:p-8">
                {previewContent}
              </div>
            </div>
          ) : (
            <Tabs
              className="min-w-0 gap-0"
              selectedKey={mobileView}
              onSelectionChange={(key) => {
                if (key === 'edit' || key === 'preview') setMobileView(key);
              }}
            >
              <Tabs.ListContainer className="mx-3 mt-3 rounded-lg bg-surface-secondary p-1 sm:mx-6">
                <Tabs.List aria-label="工作区视图" className="w-full *:min-h-11 *:min-w-0 *:flex-1 *:rounded-lg *:px-2 *:text-xs *:whitespace-nowrap">
                  <Tabs.Tab id="edit">编辑<Tabs.Indicator /></Tabs.Tab>
                  <Tabs.Tab id="preview">预览与下载<Tabs.Indicator /></Tabs.Tab>
                </Tabs.List>
              </Tabs.ListContainer>
              <Tabs.Panel className="min-w-0 p-0 data-[inert=true]:hidden" id="edit" shouldForceMount>
                <div className="min-w-0 p-3 sm:p-7">
                  {editorControls}
                  <Button className="mt-5 min-h-11 w-full" variant="secondary" onPress={() => {
                    setMobileView('preview');
                    workspaceRef.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
                  }}>预览与下载<ArrowRight aria-hidden size={16} /></Button>
                </div>
              </Tabs.Panel>
              <Tabs.Panel className="min-w-0 border-t border-separator bg-surface-secondary/45 p-3 data-[inert=true]:hidden sm:p-7" id="preview" shouldForceMount>
                {previewContent}
              </Tabs.Panel>
            </Tabs>
          )}
        </Card.Content>
      </Card>
      <CodeSamplePanel
        copiedKey={copiedCodeKey}
        encoding={state.encoding}
        format={outputFormat}
        samples={codeSamples}
        selectedKey={selectedCodeKey}
        onCopy={(sample) => void copySample(sample)}
        onEncodingChange={(encoding) => setState((current) => ({ ...current, encoding }))}
        onSelect={setSelectedCodeKey}
      />
      <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-1 pb-16 pt-6 text-xs text-muted sm:pb-8">
        <span className="font-mono">@ikenxuan/qrcode</span>
        <span>本地生成 · 开源 · 无需上传</span>
      </footer>
      <ScanDialog
        isOpen={isScanDialogOpen}
        mode={scanMode}
        onModeChange={setScanMode}
        onOpenChange={setIsScanDialogOpen}
        onOpenCamera={() => {
          setIsScanDialogOpen(false);
          router.push('/scan/');
        }}
        uploadPanel={
          <UploadScanPanel
            details={uploadDetails}
            fileInputRef={fileInputRef}
            previewUrl={uploadPreviewUrl}
            scanTimeMs={uploadScanTimeMs}
            uploadResult={uploadResult}
            onScanUpload={(file) => void scanUpload(file)}
          />
        }
      />
    </section>
  );
};
