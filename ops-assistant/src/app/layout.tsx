import './globals.css';
export const metadata = { title: 'AI Operations Assistant · Aditya Infonet', description: 'Operations chat, tasks, schedules and daily AI reports' };
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#00843f' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
