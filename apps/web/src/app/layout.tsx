import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MaktabOS — Maktab ERP + LMS Platformasi',
  description: "Ko'p maktabli zamonaviy maktab ERP va LMS ekotizimi",
  manifest: '/manifest.json',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="uz" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        {/* Inline FOUC-prevention script per Modern Web Guidance */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var s=localStorage.getItem("color-scheme");if(s==="light"||s==="dark"){document.querySelector('meta[name="color-scheme"]').content=s;}}catch(e){}`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
