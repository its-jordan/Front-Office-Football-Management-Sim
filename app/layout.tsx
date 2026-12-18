import type { Metadata } from 'next';
import './globals.css';
import { Google_Sans } from 'next/font/google';

const googleSans = Google_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

const sansFont = Google_Sans({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-g-sans',
});

export const metadata: Metadata = {
  title: 'Front Office — Franchise Management Sim',
  description:
    'Build your roster, manage the cap, and run your own pro football franchise.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang='en'>
      <body className={googleSans.className}>{children}</body>
    </html>
  );
}
