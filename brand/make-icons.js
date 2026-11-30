// Renders the Schoolsbell logo (a ringing bell) into every size the apps need. Run: node brand/make-icons.js  (needs Playwright; Chromium draws the SVG)
const { chromium } = require("playwright"); const fs = require("fs"); const path = require("path");
const root = path.join(__dirname, "..");
const THEMES = {
  school: { from: "#14b8a6", to: "#0f766e", bg: "#0f766e", badge: false },
  dev: { from: "#6366f1", to: "#3730a3", bg: "#3730a3", badge: true },   // the developer apps: same bell, indigo, with a </> badge
};
const bell = `<path d="M256 104c-17 0-30 12-32 28-54 14-90 62-90 124v56l-34 40v22h312v-22l-34-40v-56c0-62-36-110-90-124-2-16-15-28-32-28z" fill="#fff"/>
  <path d="M214 408a42 42 0 0 0 84 0z" fill="#99f6e4"/>
  <path d="M84 216c8-26 22-46 42-62M428 216c-8-26-22-46-42-62" fill="none" stroke="#99f6e4" stroke-width="16" stroke-linecap="round"/>`;
const badge = (t) => t.badge ? `<circle cx="394" cy="394" r="66" fill="#0f172a"/><text x="394" y="416" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="58" fill="#fff" text-anchor="middle">&lt;/&gt;</text>` : "";
// mode: rounded | square (full bleed) | circle | foreground (bell only, for Android adaptive icons)
function svg(t, mode, k = 1) {
  const g = `<g transform="translate(256 256) scale(${k}) translate(-256 -277)">${bell}</g>`;
  const defs = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.from}"/><stop offset="1" stop-color="${t.to}"/></linearGradient></defs>`;
  const bg = mode === "rounded" ? `<rect width="512" height="512" rx="112" fill="url(#g)"/>` : mode === "circle" ? `<circle cx="256" cy="256" r="256" fill="url(#g)"/>` : mode === "square" ? `<rect width="512" height="512" fill="url(#g)"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}${bg}${g}${mode === "foreground" ? "" : badge(t)}</svg>`;
}
(async () => {
  const b = await chromium.launch(); const page = await b.newPage();
  const png = async (markup, size, file) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<body style="margin:0;background:transparent">${markup.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body>`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, await page.screenshot({ omitBackground: true, type: "png" }));
  };
  const W = (...p) => path.join(root, ...p);
  // web (installable app + browser tab)
  fs.writeFileSync(W("web/public/icon.svg"), svg(THEMES.school, "rounded"));
  await png(svg(THEMES.school, "rounded"), 192, W("web/public/icons/icon-192.png"));
  await png(svg(THEMES.school, "rounded"), 512, W("web/public/icons/icon-512.png"));
  await png(svg(THEMES.school, "square", 0.8), 512, W("web/public/icons/maskable-512.png"));
  await png(svg(THEMES.school, "square", 0.9), 180, W("web/public/icons/apple-touch-icon.png"));
  // desktop apps
  await png(svg(THEMES.school, "rounded"), 512, W("desktop/build/icon.png"));
  await png(svg(THEMES.dev, "rounded"), 512, W("admin-desktop/build/icon.png"));
  // Android: legacy launcher icons, round icons, and the adaptive-icon foreground (bell inside the safe zone)
  const D = { mdpi: [48, 108], hdpi: [72, 162], xhdpi: [96, 216], xxhdpi: [144, 324], xxxhdpi: [192, 432] };
  for (const [dir, theme] of [["mobile", THEMES.school], ["admin-mobile", THEMES.dev]])
    for (const [d, [legacy, fg]] of Object.entries(D)) {
      const out = W(dir, "native/icons", `mipmap-${d}`);
      await png(svg(theme, "rounded"), legacy, path.join(out, "ic_launcher.png"));
      await png(svg(theme, "circle", 0.9), legacy, path.join(out, "ic_launcher_round.png"));
      await png(svg(theme, "foreground", 0.62), fg, path.join(out, "ic_launcher_foreground.png"));
    }
  fs.writeFileSync(W("mobile/native/icons/background.txt"), THEMES.school.bg); fs.writeFileSync(W("admin-mobile/native/icons/background.txt"), THEMES.dev.bg);
  fs.writeFileSync(W("brand/schoolsbell-logo.svg"), svg(THEMES.school, "rounded")); fs.writeFileSync(W("brand/schoolsbell-developer-logo.svg"), svg(THEMES.dev, "rounded"));
  await b.close(); console.log("icons written");
})();
