'use client';

import type { ReactNode } from 'react';
import { Button, Chip, Modal, Tabs } from '@heroui/react';
import { Camera, ImageUp, ScanLine, ShieldCheck } from 'lucide-react';
import { CameraScanPanel } from './camera-scan-panel';
import type { QRCodeModule } from './types';

export type ScanMode = 'camera' | 'upload';

export function ScanDialog({
  qr,
  uploadPanel,
  isOpen,
  mode,
  onModeChange,
  onOpenChange,
}: {
  qr: QRCodeModule | null;
  uploadPanel: ReactNode;
  isOpen: boolean;
  mode: ScanMode;
  onModeChange: (mode: ScanMode) => void;
  onOpenChange: (isOpen: boolean) => void;
}) {
  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
      <Button
        aria-label="打开扫码工具"
        className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-[calc(1rem+env(safe-area-inset-right))] z-30 hidden size-11 justify-center rounded-full p-0 shadow-md md:flex"
        variant="secondary"
        onPress={() => {
          onModeChange('camera');
          onOpenChange(true);
        }}
      >
        <ScanLine aria-hidden size={18} />
      </Button>
      <Modal.Backdrop className="p-2 sm:p-4" variant="opaque">
        <Modal.Container placement="auto" scroll="inside" size="lg">
          <Modal.Dialog className="max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top))] w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-surface pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
            <Modal.CloseTrigger aria-label="关闭扫码工具" className="min-h-11 min-w-11" />
            <Modal.Header className="shrink-0 pr-12">
              <div className="flex flex-wrap items-center gap-2">
                <Modal.Heading className="text-xl font-semibold">识别二维码</Modal.Heading>
                <Chip color="success" size="sm" variant="soft">仅在本机处理</Chip>
              </div>
              <p className="mt-1 text-sm text-muted">拍一张，或从图片中读取内容。</p>
            </Modal.Header>
            <Modal.Body className="min-h-0 overscroll-contain px-4 pb-4 sm:px-6">
              <Tabs
                className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4"
                selectedKey={mode}
                onSelectionChange={(key) => onModeChange(String(key) as ScanMode)}
              >
                <Tabs.ListContainer className="min-w-0">
                  <Tabs.List aria-label="识别方式" className="grid w-full grid-cols-2">
                    <Tabs.Tab className="min-h-11 min-w-0 justify-center gap-1 whitespace-nowrap px-1 text-xs" id="camera">
                      <Camera aria-hidden size={16} />拍照扫码<Tabs.Indicator />
                    </Tabs.Tab>
                    <Tabs.Tab className="min-h-11 min-w-0 justify-center gap-1 whitespace-nowrap px-1 text-xs" id="upload">
                      <ImageUp aria-hidden size={16} />图片识别<Tabs.Indicator />
                    </Tabs.Tab>
                  </Tabs.List>
                </Tabs.ListContainer>
                <Tabs.Panel className="min-w-0" id="camera">
                  {isOpen && mode === 'camera' ? <CameraScanPanel qr={qr} /> : null}
                </Tabs.Panel>
                <Tabs.Panel className="min-w-0" id="upload">
                  {isOpen && mode === 'upload' ? uploadPanel : null}
                </Tabs.Panel>
              </Tabs>
            </Modal.Body>
            <Modal.Footer className="shrink-0 justify-start gap-2 border-t border-separator px-4 py-3 text-xs text-muted sm:px-6">
              <ShieldCheck aria-hidden size={14} />画面与图片仅在本机处理
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
