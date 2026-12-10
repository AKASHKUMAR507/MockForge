import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MockForge — API & GraphQL Sandbox',
  description:
    'Lightweight REST and GraphQL mock server with stateful collections, schema validation, and live traffic inspection.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased selection:bg-zinc-500/25">{children}</body>
    </html>
  );
}
