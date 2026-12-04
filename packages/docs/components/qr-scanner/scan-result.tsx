'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Card, Chip, Spinner } from '@heroui/react';
import { ArrowUpRight, Check, CheckCheck, ChevronLeft, Copy, Link2, ScanLine, Text } from 'lucide-react';
import { formatDuration } from '../qrcode-playground/interaction-utils';
import { getSafeWebLink } from './scan-geometry';
import { useScannerSession } from './scanner-session';

export function ScanResultPage() {
  const router = useRouter();
  const { selection, capture, setCapture, isRestoring } = useScannerSession();
  const [isCopied, setIsCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const url = selection ? getSafeWebLink(selection.detail.text) : null;

  const backToCamera = () => { router.replace('/scan/'); };
  const scanAgain = () => { setCapture(null); router.replace('/scan/'); };
  const copy = async () => {
    if (!selection) return;
    try {
      await navigator.clipboard.writeText(selection.detail.text);
      setIsCopied(true);
      setCopyError('');
    }
    catch {
      setCopyError('暂时无法访问剪贴板，可以长按下方内容复制。');
    }
  };

  return (
    <main className="flex h-full min-h-0 w-screen max-w-none flex-col bg-background text-foreground">
      <header className="flex shrink-0 items-center gap-3 border-b border-separator px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
        <Button aria-label="返回相机" className="size-12 min-h-12 min-w-12 touch-manipulation rounded-full" isIconOnly variant="ghost" onPress={backToCamera}><ChevronLeft aria-hidden size={24} /></Button>
        <h1 className="text-base font-medium">二维码详情</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 sm:px-6">
        <div className="mx-auto w-full max-w-xl">
          {isRestoring ? <div className="flex justify-center py-20"><Spinner aria-label="正在读取识别结果" /></div> : selection ? (
            <>
              <div className="mb-6 flex items-center gap-3">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-success/15 text-success"><Check aria-hidden size={24} /></span>
                <div className="min-w-0"><h2 className="text-lg font-semibold">识别成功</h2><p className="mt-1 text-xs text-muted">{selection.source === 'camera' ? '相机实时识别' : '图片识别'} · 耗时 {formatDuration(selection.elapsedMs)}</p></div>
              </div>
              <Card className="min-w-0 gap-0 overflow-hidden border border-border bg-surface p-0 shadow-none">
                <Card.Header className="gap-2 border-b border-separator px-4 py-3">
                  <Card.Title className="flex items-center gap-2 text-sm"><Chip color="success" size="sm" variant="soft">{url ? <Link2 aria-hidden size={14} /> : <Text aria-hidden size={14} />}{url ? '链接' : '文本'}</Chip>二维码内容</Card.Title>
                </Card.Header>
                <Card.Content className="min-w-0 p-4"><p className="select-text whitespace-pre-wrap break-all text-sm leading-7">{selection.detail.text}</p></Card.Content>
              </Card>
              {copyError ? <Alert className="mt-4" status="warning"><Alert.Content><Alert.Description>{copyError}</Alert.Description></Alert.Content></Alert> : null}
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Button className="min-h-12 w-full touch-manipulation" onPress={() => void copy()}>{isCopied ? <CheckCheck aria-hidden size={18} /> : <Copy aria-hidden size={18} />}{isCopied ? '已复制内容' : '复制内容'}</Button>
                {url ? <Button className="min-h-12 w-full touch-manipulation" variant="secondary" onPress={() => window.open(url, '_blank', 'noopener,noreferrer')}>打开链接<ArrowUpRight aria-hidden size={18} /></Button> : null}
                <Button className="min-h-12 w-full touch-manipulation sm:col-span-2" variant="outline" onPress={scanAgain}><ScanLine aria-hidden size={18} />继续扫描</Button>
              </div>
              {capture?.results.length && capture.results.length > 1 ? <Button className="mt-3 min-h-12 w-full touch-manipulation" variant="ghost" onPress={backToCamera}>返回选择其他二维码</Button> : null}
            </>
          ) : (
            <Card className="mx-auto mt-8 max-w-sm text-center">
              <Card.Header className="items-center"><ScanLine aria-hidden className="mb-2 text-muted" size={32} /><Card.Title>还没有识别结果</Card.Title><Card.Description>打开相机，或从相册选择一张二维码图片。</Card.Description></Card.Header>
              <Card.Footer><Button className="min-h-12 w-full" onPress={scanAgain}>开始扫描</Button></Card.Footer>
            </Card>
          )}
        </div>
      </div>
    </main>
  );
}
