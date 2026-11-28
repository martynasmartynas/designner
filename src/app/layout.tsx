import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Designner — Living Brand & Design System OS",
  description:
    "Ingest any website, codify unmistakable taste, edit guidelines live, and deliver brand context & verification to every agent.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"
        />
      </head>
      <body className="min-h-screen bg-white text-[#111113] selection:bg-[#5B52D6]/15 selection:text-[#111113]">
        {children}
      </body>
    </html>
  );
}
