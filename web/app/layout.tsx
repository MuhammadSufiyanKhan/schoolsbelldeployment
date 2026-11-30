import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import SW from "@/components/sw";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Schoolsbell · School management",
  description: "Students, staff, HR, attendance, exams, fees and more in one system.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Schoolsbell" },
  icons: { icon: [{ url: "/favicon.ico", sizes: "any" }, { url: "/icon.svg?v=2", type: "image/svg+xml" }, { url: "/icons/icon-192.png?v=2", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png?v=2" },
};
export const viewport: Viewport = { themeColor: "#0f766e", width: "device-width", initialScale: 1 };

// Runs before the page is drawn, so there is no flash of the wrong theme.
const THEME_BOOT = `(function(){try{var t=localStorage.getItem("sb-theme");var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);var e=document.documentElement;e.classList.toggle("dark",d);e.classList.toggle("light",!d);e.style.colorScheme=d?"dark":"light";}catch(x){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} h-full antialiased`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} /></head>
      <body className="min-h-full font-sans">{children}<SW /></body>
    </html>
  );
}
