import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AppProviders } from './components/AppProviders';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Кезекші журналы / Журнал дежурного',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="kk">
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
