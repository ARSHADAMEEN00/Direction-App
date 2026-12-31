import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const iconSvg = readFileSync("public/icon.svg", "utf8");
const horizonSvg = readFileSync("public/horizon.svg", "utf8");

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});

try {
  for (const [size, path, fullBleed] of [
    [180, "public/apple.png", true],
    [192, "public/icon-192.png", false],
    [512, "public/icon-512.png", false],
  ]) {
    const page = await browser.newPage({
      viewport: { width: size, height: size },
      deviceScaleFactor: 1,
    });
    const svg = fullBleed ? iconSvg.replace('rx="23"', 'rx="0"') : iconSvg;
    await page.setContent(
      `<!doctype html><html><body style="margin:0;width:${size}px;height:${size}px;overflow:hidden;background:transparent">${svg.replace(
        "<svg ",
        `<svg width="${size}" height="${size}" `,
      )}</body></html>`,
    );
    await page.screenshot({ path, omitBackground: true });
    await page.close();
  }

  const og = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await og.setContent(`<!doctype html><html><body style="margin:0;width:1200px;height:630px;overflow:hidden;position:relative;font-family:-apple-system,BlinkMacSystemFont,Inter,system-ui,sans-serif;color:#fff;background:#19215d">
    <div style="position:absolute;inset:0">${horizonSvg.replace("<svg ", '<svg style="width:100%;height:100%;display:block" ')}</div>
    <div style="position:absolute;inset:0;background:linear-gradient(115deg,rgba(18,25,74,0.88) 0%,rgba(22,30,86,0.58) 55%,rgba(22,30,86,0.22) 100%)"></div>
    <div style="position:relative;z-index:1;height:100%;padding:68px 76px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between">
      <div style="display:flex;align-items:center;gap:20px">
        ${iconSvg.replace("<svg ", '<svg width="74" height="74" style="filter:drop-shadow(0 12px 26px rgba(10,14,50,0.45))" ')}
        <span style="font-size:38px;font-weight:750;letter-spacing:-1.4px">Daywise</span>
      </div>
      <div style="max-width:670px">
        <h1 style="margin:0 0 18px;font-size:66px;line-height:1.05;font-weight:760;letter-spacing:-2.6px">Balance your day.<br/>Stay on track.</h1>
        <p style="margin:0;font-size:26px;line-height:1.38;color:rgba(255,255,255,0.88);letter-spacing:-0.4px">Daily planning, energy tracking, and calm reflection for work, health, learning, family, and optional prayer times.</p>
      </div>
      <div style="display:flex;gap:14px;font-size:18px;font-weight:600;color:rgba(255,255,255,0.92)">
        <span style="padding:10px 18px;border-radius:999px;background:rgba(255,255,255,0.16);backdrop-filter:blur(12px)">Daily Timeline</span>
        <span style="padding:10px 18px;border-radius:999px;background:rgba(255,255,255,0.16);backdrop-filter:blur(12px)">5s Task Alarms</span>
        <span style="padding:10px 18px;border-radius:999px;background:rgba(255,255,255,0.16);backdrop-filter:blur(12px)">Weekly Review</span>
      </div>
    </div>
  </body></html>`);
  await og.screenshot({ path: "public/og-image.png" });
  await og.close();
} finally {
  await browser.close();
}
