import type { Metadata, Viewport } from 'next';
import { ScannerSessionProvider } from '@/components/qr-scanner/scanner-session';

export const metadata: Metadata = {
  title: '扫一扫 · @ikenxuan/qrcode',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#000000',
  colorScheme: 'dark',
};

export default function ScanLayout({ children }: { children: React.ReactNode }) {
  return (
    <ScannerSessionProvider>
      <div className="dark fixed inset-0 z-50 h-dvh w-screen max-w-none overflow-hidden overscroll-none bg-black text-white [-webkit-tap-highlight-color:transparent]" data-theme="dark">
        {children}
      </div>
    </ScannerSessionProvider>
  );
}
