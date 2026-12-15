import type { Metadata, Viewport } from "next";
// 1. Import standard Google Fonts instead of Geist
import { Inter, Roboto_Mono } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";
import { ApiCacheInstaller } from "@/components/ApiCacheInstaller";

// 2. Configure Inter as the sans-serif font, using the same variable name
const geistSans = Inter({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// 3. Configure Roboto Mono as the monospace font, using the same variable name
const geistMono = Roboto_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#2563eb",
  minimumScale: 1,
  initialScale: 1,
  width: "device-width",
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Champika Hardware",
  description: "Champika Hardware B2B Management System",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Champika Hardware",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ApiCacheInstaller />
        {children}
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
