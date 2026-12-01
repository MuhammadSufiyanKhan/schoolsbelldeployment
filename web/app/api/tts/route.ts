import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getActiveProfile } from "@/lib/auth";
import { aiReady, rateLimit, AiError } from "@/lib/ai";

// Read-aloud fallback for devices with no voice for the language (very common for Urdu on phones). Google's free text-to-speech turns the
// text into a short audio clip. Everyone who is signed in may use it (parents included); it is rate limited per person to protect the free quota.
export const maxDuration = 60;
const BASE = "https://generativelanguage.googleapis.com/v1beta";
let model: string | undefined; const cache = new Map<string, Buffer>();

async function ttsModel(key: string): Promise<string> {
  if (process.env.GEMINI_TTS_MODEL) return process.env.GEMINI_TTS_MODEL;
  if (model) return model;
  try {
    const r = await fetch(`${BASE}/models?pageSize=200`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      const ids: string[] = ((await r.json()).models ?? []).map((m: { name: string }) => m.name.replace(/^models\//, "")).filter((i: string) => /tts/.test(i) && !/pro/.test(i));
      const best = ids.sort((a, b) => Number(/preview/.test(a)) - Number(/preview/.test(b)) || b.localeCompare(a))[0];
      if (best) return (model = best);
    }
  } catch { /* use the default below */ }
  return "gemini-2.5-flash-preview-tts";
}
function wav(pcm: Buffer, rate: number): Buffer {   // the API returns raw 16-bit mono PCM; browsers need a WAV header
  const h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

export async function POST(req: Request) {
  const p = await getActiveProfile();
  if (!p) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!aiReady()) return NextResponse.json({ error: "The voice service is not set up." }, { status: 503 });
  const body = (await req.json().catch(() => ({}))) as { text?: string };
  const text = String(body.text ?? "").trim().slice(0, 600);
  if (!text) return NextResponse.json({ error: "Nothing to read." }, { status: 400 });
  const id = createHash("sha256").update(text).digest("hex"), hit = cache.get(id);
  const headers = { "Content-Type": "audio/wav", "Cache-Control": "private, max-age=3600" };
  if (hit) return new Response(new Uint8Array(hit), { headers });
  try {
    rateLimit(`tts:${p.id}`, 20);
    const key = process.env.GEMINI_API_KEY!, m = await ttsModel(key);
    const r = await fetch(`${BASE}/models/${m}:generateContent`, {
      method: "POST", headers: { "x-goog-api-key": key, "Content-Type": "application/json" }, signal: AbortSignal.timeout(45000),
      body: JSON.stringify({ contents: [{ parts: [{ text }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } } } }),
    });
    if (!r.ok) { console.error("[tts] failure", r.status, (await r.text()).slice(0, 200)); return NextResponse.json({ error: r.status === 429 ? "The voice service is busy. Try again in a minute." : "The voice service could not read this." }, { status: 502 }); }
    const part = ((await r.json()).candidates?.[0]?.content?.parts ?? []).find((x: { inlineData?: unknown }) => x.inlineData) as { inlineData: { data: string; mimeType?: string } } | undefined;
    if (!part) return NextResponse.json({ error: "The voice service returned no audio." }, { status: 502 });
    const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType ?? "")?.[1] ?? 24000);
    const out = wav(Buffer.from(part.inlineData.data, "base64"), rate);
    if (cache.size >= 24) cache.delete(cache.keys().next().value!); cache.set(id, out);
    return new Response(new Uint8Array(out), { headers });
  } catch (e) { return NextResponse.json({ error: e instanceof AiError ? e.userMessage : "The voice service could not read this." }, { status: 502 }); }
}
