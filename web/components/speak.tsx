"use client";
import { useEffect, useRef, useState } from "react";

const isUrdu = (t: string) => /[؀-ۿ]/.test(t);
const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";   // a silent clip, played inside the tap so phones allow the real audio later
type Cap = { isNativePlatform?: () => boolean; Plugins?: { TextToSpeech?: { speak(o: object): Promise<void>; stop(): Promise<void>; isLanguageSupported(o: { lang: string }): Promise<{ supported: boolean }> } } };
const nativeTts = () => { const c = (window as unknown as { Capacitor?: Cap }).Capacitor; return c?.isNativePlatform?.() ? c.Plugins?.TextToSpeech : undefined; };
const chunks = (t: string, max = 450) => { const out: string[] = []; let cur = ""; for (const s of t.replace(/\s+/g, " ").split(/(?<=[.!?۔؟])\s+/)) { if ((cur + " " + s).length > max && cur) { out.push(cur); cur = ""; } cur = (cur + " " + s).trim(); while (cur.length > max) { out.push(cur.slice(0, max)); cur = cur.slice(max); } } if (cur) out.push(cur); return out; };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Reads text aloud. Tries, in order: the Android app's own speech engine, the browser's built-in voices, then a server-made voice
 *  (so a phone with no Urdu voice installed can still read Urdu). Never hides the button: if nothing works it says why. */
export default function Speak({ text, label = "Listen" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "loading" | "speaking">("idle");
  const [note, setNote] = useState("");
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);
  const urdu = isUrdu(text), lang = urdu ? "ur-PK" : "en-US";

  async function browserVoice(): Promise<"ok" | "none"> {
    if (!("speechSynthesis" in window)) return "none";
    const syn = window.speechSynthesis;
    let voices = syn.getVoices(); for (let i = 0; i < 6 && !voices.length; i++) { await wait(200); voices = syn.getVoices(); }   // phones load their voices a moment after the page
    const v = voices.find((x) => x.lang.toLowerCase().replace("_", "-").startsWith(urdu ? "ur" : "en"));
    if (urdu && !v) return "none";                                       // no Urdu voice: use the server voice instead
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(text); u.lang = lang; if (v) u.voice = v;
      let started = false; u.onstart = () => { started = true; setState("speaking"); };
      u.onend = () => resolve("ok"); u.onerror = () => resolve(started ? "ok" : "none");   // an error before it started means this device cannot speak it
      stop.current = () => { syn.cancel(); resolve("ok"); };
      syn.cancel(); syn.speak(u);
      setTimeout(() => { if (!started && !syn.speaking) resolve("none"); }, 2500);
    });
  }
  async function serverVoice(audio: HTMLAudioElement): Promise<void> {
    const ctl = new AbortController(); let stopped = false;
    stop.current = () => { stopped = true; ctl.abort(); audio.pause(); };
    for (const part of chunks(text)) {
      if (stopped) return;
      const r = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: part }), signal: ctl.signal });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || "The voice could not be made."); }
      audio.src = URL.createObjectURL(await r.blob());
      setState("speaking");
      await new Promise<void>((res, rej) => { audio.onended = () => res(); audio.onerror = () => rej(new Error("This device could not play the voice.")); audio.play().catch(rej); });
    }
  }
  async function toggle() {
    if (state !== "idle") { stop.current(); setState("idle"); return; }
    const audio = new Audio(SILENT); audio.play().catch(() => {});       // inside the tap, so the browser allows audio later
    setNote(""); setState("loading");
    try {
      const n = nativeTts();
      if (n) {                                                            // the Android app: the phone's own speech engine
        let supported = true; try { supported = (await n.isLanguageSupported({ lang })).supported !== false; } catch { /* assume yes */ }
        if (supported) { stop.current = () => { void n.stop().catch(() => {}); }; setState("speaking"); await n.speak({ text, lang, rate: 0.95, pitch: 1, volume: 1, category: "ambient" }); setState("idle"); return; }
      }
      if ((await browserVoice()) === "ok") { setState("idle"); return; }
      await serverVoice(audio);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setNote(e instanceof Error && e.message ? e.message : "Read aloud is not available right now.");
    }
    setState("idle");
  }
  return (
    <span className="inline-flex flex-col items-start">
      <button type="button" onClick={toggle} disabled={state === "loading"} className="rounded-lg border border-line px-3 py-1 text-sm font-semibold disabled:opacity-60">{state === "speaking" ? "⏹ Stop" : state === "loading" ? "… Loading" : `🔊 ${label}`}</button>
      {note && <span className="mt-1 max-w-xs text-xs text-mute">{note}{urdu ? " You can also install an Urdu voice: Android Settings → Languages → Text-to-speech." : ""}</span>}
    </span>
  );
}
