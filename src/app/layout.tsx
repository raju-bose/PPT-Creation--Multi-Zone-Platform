import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'PPT Creation Photo Upload - Multi Zone Platform',
  description: 'North Zone and East Zone site photo packs in one platform.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <img
          src="/aditya-logo.png"
          alt="Aditya Infonet"
          style={{ position: 'fixed', top: 8, right: 10, height: 26, width: 'auto', zIndex: 50, pointerEvents: 'none', borderRadius: 4 }}
        />
        {children}
      </body>
    </html>
  );
}
