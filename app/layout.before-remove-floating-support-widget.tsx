import DashboardSupportTicketFloatingWidget from "./components/DashboardSupportTicketFloatingWidget";
import LoginAssistant from "./components/LoginAssistant";
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TPOMS',
  description: 'Tenant Property & Occupancy Management System',
  icons: { 
  icon: '/favicon.svg',
  shortcut: '/favicon.svg',
  apple: '/favicon.svg',
 },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
  <html lang="en">
  <body className="bg-[var(--tp-card-surface)] text-white antialiased">
  <div className="min-h-screen bg-[var(--tp-card-surface)] text-white">
  {children}
  </div>
          <LoginAssistant />
              <DashboardSupportTicketFloatingWidget />
      </body>
  </html>
  );
}




