import type { Metadata } from 'next';

export const metadata: Metadata = {
  verification: {
    google: 'test-google', yandex: 'test-yandex', other: { 'msvalidate.01': 'test-bing' },
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
