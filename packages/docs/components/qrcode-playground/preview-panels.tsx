'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { gsap } from 'gsap';
import {
  Alert,
  Button,
  Card,
  Chip,
  Separator,
  Skeleton,
  Spinner,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
} from '@heroui/react';
import { ArrowDownToLine, Check, CheckCircle2, Copy, ScanLine, Timer, Upload } from 'lucide-react';
import { formats } from './constants';
import { getOverlayShape, getOverlayStrokeWidth } from './annotate';
import { ResultBlock } from './shared-controls';
import type { OutputFormat, ScanDetails } from './types';
import { formatMegabytes } from './utils';
import { formatDuration } from './interaction-utils';

/** 在原图上叠加识别到的二维码范围。 */
function ScanOverlay({ details }: { details: ScanDetails[] }) {
  const { width = 0, height = 0 } = details[0] ?? {};
  if (!width || !height || !details.length) return null;

  const shapeProps = {
    fill: '#22c55e',
    fillOpacity: 0.12,
    stroke: '#22c55e',
    strokeLinejoin: 'round' as const,
  };

  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full"
      preserveAspectRatio="none"
      viewBox={`0 0 ${width} ${height}`}
    >
      {details.map((detail, index) => {
        const shape = getOverlayShape(detail);
        if (!shape) return null;
        const strokeWidth = getOverlayStrokeWidth(shape);
        if (!strokeWidth) return null;
        return shape.kind === 'circle' ? (
          <circle key={index} cx={shape.cx} cy={shape.cy} r={shape.r} strokeWidth={strokeWidth} {...shapeProps} />
        ) : (
          <polygon
            key={index}
            points={shape.points.map((point) => `${point.x},${point.y}`).join(' ')}
            strokeWidth={strokeWidth}
            {...shapeProps}
          />
        );
      })}
    </svg>
  );
}

export function PreviewPanel({
  format,
  size,
  isDy,
  byteLength,
  generationTimeMs,
  scanTimeMs,
  previewUrl,
  isRendering,
  error,
  scanResult,
  copied,
  onDownload,
  onScanCurrent,
  onCopyCode,
  onFormatChange,
}: {
  format: OutputFormat;
  size: number;
  isDy: boolean;
  byteLength: number;
  generationTimeMs: number | null;
  scanTimeMs: number | null;
  previewUrl: string;
  isRendering: boolean;
  error: string;
  scanResult: string;
  copied: boolean;
  onDownload: () => void;
  onScanCurrent: () => void;
  onCopyCode: () => void;
  onFormatChange: (format: OutputFormat) => void;
}) {
  const isReady = Boolean(previewUrl) && !isRendering && !error;
  const previewImageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const image = previewImageRef.current;
    if (!image || !previewUrl) return;

    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(
        image,
        { autoAlpha: 0.65, scale: 0.97 },
        { autoAlpha: 1, scale: 1, duration: 0.28, ease: 'power2.out', clearProps: 'opacity,transform,visibility' },
      );
    });
    return () => media.revert();
  }, [previewUrl]);

  return (
    <Card aria-label="预览与下载" className="min-w-0 gap-0 border-0 bg-transparent p-0 shadow-none">
      <Card.Header className="flex w-full items-center justify-between gap-3 px-0 pb-4 pt-0">
        <div className="grid gap-1">
          <Card.Title className="text-sm font-semibold">实时预览</Card.Title>
          <Card.Description>每次调整都会自动重新生成</Card.Description>
        </div>
        <Chip
          aria-live="polite"
          color={error ? 'danger' : isRendering ? 'default' : 'success'}
          size="sm"
          variant="soft"
        >
          {isRendering ? <Spinner aria-hidden size="sm" /> : error ? null : <Check aria-hidden size={12} />}
          {error ? '生成失败' : isRendering ? '生成中' : previewUrl ? '已同步' : '准备中'}
        </Chip>
      </Card.Header>

      <Card.Content className="grid min-w-0 gap-4 p-0">
        <div
          aria-busy={isRendering}
          className="grid min-h-56 place-items-center overflow-hidden rounded-2xl border border-border/70 bg-surface-secondary/60 p-3 sm:min-h-80 sm:p-6"
        >
          {previewUrl ? (
            // eslint-disable-next-line next/no-img-element -- Generated browser object/data URL.
            <img
              ref={previewImageRef}
              alt={isDy ? '实时生成的抖音码' : '实时生成的二维码'}
              className={`aspect-square w-44 max-w-full object-contain drop-shadow-[0_12px_24px_rgb(0_0_0_/_0.08)] transition-opacity duration-200 motion-reduce:transition-none min-[380px]:w-52 sm:w-60 ${error ? 'opacity-30' : ''}`}
              src={previewUrl}
            />
          ) : (
            <div className="grid justify-items-center gap-4" role="status">
              <Skeleton className="aspect-square w-48 max-w-full rounded-xl" />
              <span className="flex items-center gap-2 text-xs text-muted"><Spinner size="sm" />正在准备画布…</span>
            </div>
          )}
        </div>

        {error ? (
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content><Alert.Title>二维码生成失败</Alert.Title><Alert.Description>{error}</Alert.Description></Alert.Content>
          </Alert>
        ) : null}

        <div aria-label="二维码信息" className="flex flex-wrap items-center justify-center gap-2">
          <Chip size="sm" variant="tertiary" className="font-mono text-[10px]">{isDy ? 'DOUYIN' : 'QR CODE'}</Chip>
          <Chip size="sm" variant="tertiary" className="font-mono text-[10px]">{size} × {size} px</Chip>
          <Chip size="sm" variant="tertiary" className="font-mono text-[10px]">{formatMegabytes(byteLength)}</Chip>
          <Chip aria-label={`生成耗时 ${isRendering ? '生成中' : formatDuration(generationTimeMs)}`} color="accent" size="sm" variant="soft">
            <Timer aria-hidden size={12} />生成 {isRendering ? '中…' : formatDuration(generationTimeMs)}
          </Chip>
        </div>

        <Separator />

        <section aria-labelledby="export-heading" className="grid min-w-0 gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="grid gap-1">
              <h2 className="text-sm font-semibold" id="export-heading">导出作品</h2>
              <p className="text-xs text-muted">选择适合你的文件格式</p>
            </div>
            <span className="font-mono text-xs text-muted">03 / 03</span>
          </div>

          <ToggleButtonGroup
            aria-label="输出格式"
            fullWidth
            isDetached
            className="w-full rounded-xl bg-surface-secondary p-1"
            selectedKeys={new Set([format])}
            selectionMode="single"
            onSelectionChange={(keys) => {
              const selected = [...keys][0];
              if (selected) onFormatChange(selected as OutputFormat);
            }}
          >
            {formats.map((item) => (
              <ToggleButton key={item.value} className="min-h-11 min-w-0 flex-1 justify-center px-1 font-mono text-xs data-[selected=true]:bg-surface data-[selected=true]:font-semibold data-[selected=true]:text-foreground data-[selected=true]:shadow-sm" id={item.value} variant="ghost">
                {item.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>

          <Button className="min-h-12 w-full justify-start px-4" isDisabled={!isReady} onPress={onDownload}>
            <ArrowDownToLine aria-hidden size={17} />
            下载 {format.toUpperCase()}
            <span aria-hidden="true" className="ml-auto">→</span>
          </Button>
          <p className="text-center text-xs leading-5 text-muted">
            {format === 'svg' ? '矢量图形，放大依然清晰' : format === 'jpeg' ? '通用图片格式，透明区域将填充为白色' : format === 'webp' ? '更小的文件，支持透明背景' : '高清图片，支持透明背景'}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button className="min-h-10" isDisabled={!isReady} size="sm" variant="ghost" onPress={onScanCurrent}>
              <ScanLine aria-hidden size={14} />验证识别
            </Button>
            <Separator orientation="vertical" className="h-5" />
            <Tooltip delay={400}>
              <Button className="min-h-10" size="sm" variant="ghost" onPress={onCopyCode}>
                {copied ? <CheckCircle2 aria-hidden /> : <Copy aria-hidden />}{copied ? '已复制' : '复制代码'}
              </Button>
              <Tooltip.Content>复制当前配置的调用示例</Tooltip.Content>
            </Tooltip>
          </div>
          {scanResult !== '尚未扫描' ? <ResultBlock durationMs={scanTimeMs} durationLabel="识别耗时" label="当前预览识别结果" value={scanResult} /> : null}
        </section>
      </Card.Content>
    </Card>
  );
}

export function UploadScanPanel({
  fileInputRef,
  previewUrl,
  details,
  uploadResult,
  scanTimeMs,
  onScanUpload,
}: {
  fileInputRef: RefObject<HTMLInputElement | null>;
  previewUrl: string;
  details: ScanDetails[] | null;
  uploadResult: string;
  scanTimeMs: number | null;
  onScanUpload: (file: File | undefined) => void;
}) {
  return (
    <Card className="min-w-0 gap-4 border-0 bg-transparent p-0 shadow-none">
      <Card.Header className="flex min-w-0 flex-col items-start gap-3 px-0 pt-0 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid min-w-0 gap-1">
          <Card.Title className="text-lg">上传图片扫码</Card.Title>
          <Card.Description>支持点击选择，或在页面任意非输入区域粘贴图片；识别后会标出二维码位置。</Card.Description>
        </div>
        <Button className="min-h-11 shrink-0" isDisabled={!previewUrl} size="sm" variant="secondary" onPress={() => fileInputRef.current?.click()}>
          <Upload aria-hidden />重新上传
        </Button>
      </Card.Header>
      <Card.Content className="grid w-full min-w-0 gap-4 px-0 pb-0">
        <input
          ref={fileInputRef}
          className="sr-only"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label="选择待识别图片"
          onChange={(event) => {
            onScanUpload(event.currentTarget.files?.[0]);
            event.currentTarget.value = '';
          }}
        />
        {previewUrl ? null : (
          <Button
            className="group flex min-h-36 w-full min-w-0 max-w-full flex-col items-stretch justify-center gap-3 whitespace-normal rounded-xl border border-dashed border-border bg-surface-secondary/60 px-4 text-center transition-colors hover:border-rust/50 hover:bg-rust-soft/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            variant="ghost"
            onPress={() => fileInputRef.current?.click()}
          >
            <span className="grid size-11 place-items-center rounded-full bg-surface text-rust shadow-sm transition-transform group-hover:-translate-y-0.5 motion-reduce:transition-none">
              <Upload aria-hidden className="size-5" />
            </span>
            <span className="grid min-w-0 max-w-full gap-1">
              <span className="max-w-full text-sm font-medium text-foreground">点击选择图片</span>
              <span className="max-w-full text-xs text-muted [overflow-wrap:anywhere]">也可以直接粘贴 PNG / JPEG / WebP</span>
            </span>
          </Button>
        )}
        {previewUrl ? (
          <div className="flex justify-center">
            <a
              aria-label="在新标签页打开标注后的图片"
              className="relative inline-block max-w-full cursor-zoom-in rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              href={previewUrl}
              rel="noreferrer"
              target="_blank"
              title="在新标签页打开标注后的图片"
            >
              {/* eslint-disable-next-line next/no-img-element -- Preview URL is created from a local file. */}
              <img alt="待扫描图片" className="block h-auto max-h-70 w-auto max-w-full rounded-lg border border-border object-contain" src={previewUrl} />
              {details ? <ScanOverlay details={details} /> : null}
            </a>
          </div>
        ) : null}
        <ResultBlock durationMs={scanTimeMs} durationLabel="识别耗时" label="上传图片识别结果" value={uploadResult} />
      </Card.Content>
    </Card>
  );
}
