import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "Convene",
  description: "Personal Wuthering Waves Convene tracker",
  icons: { icon: "/Logo/favicon.png", apple: "/Logo/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#0b0d0f",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <body className="font-sans antialiased">
        {children}
      </body>
    </html>
  );
}