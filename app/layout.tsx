import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Mem1 — Cognitive Memory for AI Agents',
  description:
    'Mem1 gives AI agents persistent cognition: episodic experiences, semantic preferences, importance-weighted retention, and periodic reflection.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
