"use client";
import { useEffect } from "react";
export default function SW() {
  useEffect(() => { if (location.pathname.startsWith("/dev")) return; /* the developer panel is never cached offline */ if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {}); }, []);
  return null;
}
