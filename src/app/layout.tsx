import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TWA Atelier · Admin',
  description: 'Store operations and content management for TWA Atelier.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
