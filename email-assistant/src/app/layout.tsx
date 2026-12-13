import './globals.css';
export const metadata = { title: 'AI Email Assistant · Aditya Infonet', description: 'Write professional emails with AI' };
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#1565c0' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
