import type { Metadata, Viewport } from 'next';
import { HomeHero, QRCodePlayground } from '@/components/qrcode-playground';

export const metadata: Metadata = {
  title: '二维码生成与识别 | @ikenxuan/qrcode',
  description: '基于 Rust 与 WebAssembly 的二维码工具库，支持标准二维码与抖音码的生成、识别、样式定制及 PNG、JPEG、WebP、SVG 导出，提供浏览器和 Node.js API。',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function HomePage() {
  return (
    <main className="flex min-w-0 flex-1 flex-col overflow-x-clip bg-background text-foreground">
      <HomeHero />
      <QRCodePlayground />
    </main>
  );
}
