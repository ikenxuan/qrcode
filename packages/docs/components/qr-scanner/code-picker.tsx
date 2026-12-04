'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@heroui/react';
import { getOverlayShape } from '../qrcode-playground/annotate';
import { getCodeMarkerSize, getContainedFrame } from './scan-geometry';
import type { ScanCapture } from './scanner-session';

const markerClasses = {
  44: 'size-11 min-h-11 min-w-11 text-sm',
  48: 'size-12 min-h-12 min-w-12 text-sm',
  52: 'size-13 min-h-13 min-w-13 text-sm',
  56: 'size-14 min-h-14 min-w-14 text-base',
  60: 'size-15 min-h-15 min-w-15 text-base',
  64: 'size-16 min-h-16 min-w-16 text-base',
  68: 'size-17 min-h-17 min-w-17 text-lg',
  72: 'size-18 min-h-18 min-w-18 text-lg',
  76: 'size-19 min-h-19 min-w-19 text-xl',
} as const;

/** SVG image, outlines and button positions use the same object-contain mapping. */
export function CodePicker({ capture, onSelect }: {
  capture: ScanCapture;
  onSelect: (index: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1, height: 1 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => {
      setSize({ width: container.clientWidth, height: container.clientHeight });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const fit = getContainedFrame(capture, size);

  return (
    <div ref={containerRef} className="absolute inset-0 overflow-hidden bg-black" data-code-picker>
      <svg aria-label={`已暂停画面，识别到 ${capture.results.length} 个二维码，请选择编号`} className="absolute inset-0 h-full w-full" viewBox={`0 0 ${size.width} ${size.height}`}>
        {fit ? (
          <>
            <image height={fit.height} href={capture.image} width={fit.width} x={fit.x} y={fit.y} />
            <rect className="fill-black/30" height={size.height} width={size.width} />
            {capture.results.map((detail, index) => {
              const shape = getOverlayShape(detail);
              if (!shape) return null;
              const mapX = (x: number) => fit.x + x / detail.width * fit.width;
              const mapY = (y: number) => fit.y + y / detail.height * fit.height;
              const center = shape.kind === 'circle'
                ? { x: shape.cx, y: shape.cy }
                : shape.points.reduce((sum, point) => ({ x: sum.x + point.x / shape.points.length, y: sum.y + point.y / shape.points.length }), { x: 0, y: 0 });
              const codeSide = shape.kind === 'circle'
                ? shape.r * 2
                : Math.max(
                    Math.max(...shape.points.map((point) => point.x)) - Math.min(...shape.points.map((point) => point.x)),
                    Math.max(...shape.points.map((point) => point.y)) - Math.min(...shape.points.map((point) => point.y)),
                  );
              const markerSize = getCodeMarkerSize(codeSide, fit.scale);
              const markerRadius = markerSize / 2;
              const x = Math.max(markerRadius, Math.min(size.width - markerRadius, mapX(center.x)));
              const y = Math.max(markerRadius, Math.min(size.height - markerRadius, mapY(center.y)));
              return (
                <g key={index}>
                  {shape.kind === 'circle' ? (
                    <ellipse className="fill-success/15 stroke-success" cx={mapX(shape.cx)} cy={mapY(shape.cy)} rx={shape.r / detail.width * fit.width} ry={shape.r / detail.height * fit.height} strokeWidth={2} />
                  ) : (
                    <polygon className="fill-success/15 stroke-success" points={shape.points.map((point) => `${mapX(point.x)},${mapY(point.y)}`).join(' ')} strokeLinejoin="round" strokeWidth={2} />
                  )}
                  <foreignObject height={markerSize} width={markerSize} x={x - markerRadius} y={y - markerRadius}>
                    <Button
                      aria-label={`查看二维码 ${index + 1}：${detail.text.slice(0, 60)}`}
                      className={`${markerClasses[markerSize as keyof typeof markerClasses]} touch-manipulation select-none rounded-full border-2 border-white bg-success p-0 font-bold text-success-foreground shadow-lg transition-transform duration-150 active:scale-95 data-[hovered=true]:bg-success data-[pressed=true]:opacity-80`}
                      isIconOnly
                      onPress={() => onSelect(index)}
                    >
                      {index + 1}
                    </Button>
                  </foreignObject>
                </g>
              );
            })}
          </>
        ) : null}
      </svg>
    </div>
  );
}
