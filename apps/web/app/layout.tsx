import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@obg/ui/globals.css';
import { strings } from '../lib/strings.en';

export const metadata: Metadata = {
  title: strings.appName,
  description: strings.meta.description,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
