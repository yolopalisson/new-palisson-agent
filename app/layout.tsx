import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { MotionProvider } from '@/components/motion-provider';
import { ScrollToTop } from '@/components/scroll-to-top';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
  preload: false,
});

const baseUrl =
  process.env.APP_BASE_URL ??
  process.env.NEXT_PUBLIC_BASE_URL ??
  'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: 'Palisson Agent — Tech & Media',
  description:
    'Marketing agent for Palisson Tech & Media: GA4 insights, briefs, outreach, and competitor research.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#F6F4EF',
  colorScheme: 'light',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}>
        <MotionProvider>
          {children}
          <ScrollToTop />
        </MotionProvider>
      </body>
    </html>
  );
}