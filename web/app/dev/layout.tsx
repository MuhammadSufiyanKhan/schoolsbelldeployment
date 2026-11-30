import type { Metadata } from "next";

// The developer panel has its own tab icon (the indigo bell) and name.
export const metadata: Metadata = {
  title: "Schoolsbell Developer",
  robots: { index: false, follow: false },
  icons: { icon: [{ url: "/favicon-dev.ico", sizes: "any" }, { url: "/icon-dev.svg", type: "image/svg+xml" }] },
};
export default function DevRoot({ children }: { children: React.ReactNode }) { return children; }
