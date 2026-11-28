import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { InlineImagePart } from "./gemini";
import { validatePublicUrl } from "./url-ingestor";

const execFileAsync = promisify(execFile);

const CHROME_CANDIDATES = [
  process.env.CHROME_EXECUTABLE_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((p): p is string => Boolean(p));

export function findLocalChromeBinary(): string | null {
  for (const p of CHROME_CANDIDATES) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      // ignore
    }
  }
  return null;
}

export interface ComputedElementStyle {
  tag: string;
  backgroundColor: string;
  color: string;
  fontFamily: string;
  fontSize: string;
  fontWeight: string;
  lineHeight: string;
  letterSpacing: string;
  borderRadius: string;
  boxShadow: string;
}

export interface RenderedPageCapture {
  screenshot: InlineImagePart;
  previewDataUrl: string;
  computedStyles: ComputedElementStyle[];
  renderedTitle?: string;
}

/**
 * Captures a real 1440x900 above-the-fold screenshot AND real browser getComputedStyle()
 * measurements using Playwright (preferred), falling back to local Chrome CLI if installed.
 */
export async function captureRenderedPageScreenshot(
  rawUrl: string
): Promise<RenderedPageCapture | null> {
  const validated = validatePublicUrl(rawUrl);

  // 1. Preferred path: Playwright headless Chromium (screenshot + real getComputedStyle)
  try {
    const pw = await import("playwright");
    const browser = await pw.chromium.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-gpu"],
    });
    try {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
        userAgent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      });
      const page = await context.newPage();
      await page.goto(validated.toString(), {
        waitUntil: "domcontentloaded",
        timeout: 15_000,
      });
      // Allow web fonts & hero animations to settle
      await page.waitForTimeout(1800);

      const computedStyles = await page.evaluate(() => {
        const pick = (selector: string, label: string) => {
          const el = document.querySelector(selector);
          if (!el) return null;
          const cs = window.getComputedStyle(el);
          return {
            tag: label,
            backgroundColor: cs.backgroundColor,
            color: cs.color,
            fontFamily: cs.fontFamily,
            fontSize: cs.fontSize,
            fontWeight: cs.fontWeight,
            lineHeight: cs.lineHeight,
            letterSpacing: cs.letterSpacing,
            borderRadius: cs.borderRadius,
            boxShadow: cs.boxShadow,
          };
        };

        return [
          pick("body", "body"),
          pick("header, nav", "header"),
          pick("h1", "h1"),
          pick("h2", "h2"),
          pick("main p, section p, p", "body_copy"),
          pick("main button, main a[class*='btn' i], main a[class*='button' i], header a[class*='btn' i], button", "primary_cta"),
        ].filter((x): x is NonNullable<typeof x> => x !== null);
      });

      const renderedTitle = await page.title().catch(() => undefined);
      const screenshotBuf = await page.screenshot({
        type: "jpeg",
        quality: 84,
        fullPage: false,
      });

      const base64Data = screenshotBuf.toString("base64");
      return {
        screenshot: {
          mimeType: "image/jpeg",
          base64Data,
          label: `Live rendered screenshot of ${validated.hostname} (1440x900 desktop)`,
        },
        previewDataUrl: `data:image/jpeg;base64,${base64Data}`,
        computedStyles,
        renderedTitle,
      };
    } finally {
      await browser.close();
    }
  } catch {
    // Fall through to local Chrome binary fallback
  }

  // 2. Fallback path: local Chrome/Chromium CLI if available
  const chromeBin = findLocalChromeBinary();
  if (!chromeBin) return null;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "designner-shot-"));
  const outPath = path.join(tmpDir, "hero.png");

  try {
    await execFileAsync(
      chromeBin,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--hide-scrollbars",
        "--window-size=1440,900",
        "--virtual-time-budget=4000",
        `--screenshot=${outPath}`,
        validated.toString(),
      ],
      { timeout: 15_000 }
    );

    if (!fs.existsSync(outPath)) return null;
    const buf = fs.readFileSync(outPath);
    if (buf.length === 0 || buf.length > 3_500_000) return null;

    const base64Data = buf.toString("base64");
    return {
      screenshot: {
        mimeType: "image/png",
        base64Data,
        label: `Rendered above-the-fold screenshot of ${validated.hostname} (1440x900)`,
      },
      previewDataUrl: `data:image/png;base64,${base64Data}`,
      computedStyles: [],
    };
  } catch {
    return null;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
