import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { InlineImagePart } from "./gemini";
import type {
  ComponentBlueprint,
  MeasuredElementRecipe,
  SurfaceBand,
  VisualDna,
} from "./types";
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

export type ComputedElementStyle = MeasuredElementRecipe;

export interface RenderedPageCapture {
  screenshot: InlineImagePart;
  sectionScreenshot?: InlineImagePart | null;
  contrastBandScreenshot?: InlineImagePart | null;
  previewDataUrl: string;
  sectionPreviewDataUrl?: string | null;
  contrastBandPreviewDataUrl?: string | null;
  fontFaceCss: string;
  loadedFonts: string[];
  computedStyles: ComputedElementStyle[];
  gradients: string[];
  surfaceBands: SurfaceBand[];
  radiusScale: Array<{ value: string; usage: string }>;
  spacingRhythm?: VisualDna["spacingRhythm"];
  componentBlueprints: ComponentBlueprint[];
  areaWeightedPalette: Array<{ hex: string; role: string; areaPct: number }>;
  capturedCssVariables: Array<{ name: string; value: string }>;
  renderedLogoSvg?: string | null;
  renderedTitle?: string;
}

export interface RenderedHtmlSnapshot {
  screenshot: InlineImagePart;
  dataUrl: string;
  telemetry: {
    loadedFonts: string[];
    hasHorizontalOverflow: boolean;
    bodyHeight: number;
    renderedBg: string;
    visibleElementsCount: number;
  };
}

function resolveCssUrls(cssBlock: string, baseHref: string): string {
  return cssBlock.replace(
    /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi,
    (_m, _q, rawU: string) => {
      const cleaned = rawU.trim();
      if (/^(data:|https?:)/i.test(cleaned)) return `url("${cleaned}")`;
      try {
        return `url("${new URL(cleaned, baseHref).toString()}")`;
      } catch {
        return `url("${cleaned}")`;
      }
    }
  );
}

/**
 * Extracts @font-face declarations, :root custom properties, and gradients
 * directly from intercepted CSS network responses (bypassing browser CORS blocks on sheet.cssRules).
 */
function parseInterceptedStylesheets(
  sheets: Array<{ href: string; css: string }>,
  loadedFonts: string[]
): {
  fontFaceCss: string;
  cssVariables: Array<{ name: string; value: string }>;
  gradients: string[];
} {
  const fontFaceRules: string[] = [];
  const seenFontBlocks = new Set<string>();
  const cssVars = new Map<string, string>();
  const gradients = new Set<string>();

  const loadedLower = loadedFonts.map((f) => f.toLowerCase());

  for (const sheet of sheets) {
    const css = sheet.css;
    if (!css) continue;

    // 1. Balanced @font-face block extraction
    const ffRegex = /@font-face\s*\{([^}]+)\}/gi;
    let m: RegExpExecArray | null;
    while ((m = ffRegex.exec(css)) !== null) {
      const body = m[1];
      if (!/url\(/i.test(body)) continue;
      const famMatch = body.match(/font-family\s*:\s*['"]?([^'";}]+)['"]?/i);
      const fam = famMatch?.[1]?.trim().toLowerCase() || "";
      // Prioritize fonts that actually loaded on the page (if loadedFonts is non-empty)
      if (
        loadedLower.length > 0 &&
        fam &&
        !loadedLower.some((lf) => lf.includes(fam) || fam.includes(lf))
      ) {
        continue;
      }
      // Prefer latin / default subsets; skip giant cyrillic/vietnamese/greek-only subsets when unicode-range is explicit
      if (
        /unicode-range\s*:/i.test(body) &&
        !/U\+0000-00FF|U\+0020/i.test(body)
      ) {
        continue;
      }
      const resolved = resolveCssUrls(`@font-face { ${body.trim()} }`, sheet.href);
      if (!seenFontBlocks.has(resolved) && fontFaceRules.length < 24) {
        seenFontBlocks.add(resolved);
        fontFaceRules.push(resolved);
      }
    }

    // 2. :root / html / [data-theme] CSS custom properties
    const rootBlockRegex = /(?::root|html|\[data-theme[^\]]*\])\s*\{([^}]+)\}/gi;
    let rm: RegExpExecArray | null;
    while ((rm = rootBlockRegex.exec(css)) !== null) {
      const varRegex = /(--[a-zA-Z0-9_-]{2,60})\s*:\s*([^;{}]{1,140});/g;
      let vm: RegExpExecArray | null;
      while ((vm = varRegex.exec(rm[1])) !== null) {
        const name = vm[1].trim();
        const val = vm[2].trim();
        if (!cssVars.has(name) && cssVars.size < 140) {
          cssVars.set(name, val);
        }
      }
    }

    // 3. CSS gradients
    const gradRegex =
      /(?:linear|radial|conic)-gradient\((?:[^()]+|\([^()]*\))+\)/gi;
    let gm: RegExpExecArray | null;
    while ((gm = gradRegex.exec(css)) !== null) {
      const g = gm[0].replace(/\s+/g, " ").trim();
      if (g.length >= 22 && g.length <= 220 && gradients.size < 16) {
        gradients.add(g);
      }
    }
  }

  return {
    fontFaceCss: fontFaceRules.join("\n").slice(0, 22_000),
    cssVariables: [...cssVars.entries()].map(([name, value]) => ({ name, value })),
    gradients: [...gradients],
  };
}

/**
 * Deep Visual DNA capture via headless Chromium (Playwright):
 * 1. Intercepts ALL loaded CSS responses (CORS-proof) for real @font-face, :root vars, and gradients
 * 2. Extracts pixel-area weighted visual palette, section band alternation, radius scale, spacing rhythm
 * 3. Extracts role-scored computed recipes + pruned canonical DOM/CSS component blueprints
 * 4. Probes real :hover states on live CTA buttons & cards via Playwright .hover()
 * 5. Captures up to 3 strategic 1440x900 desktop screenshots (Hero, Mid-Page Cards, Dark/Contrast Band)
 */
export async function captureRenderedPageScreenshot(
  rawUrl: string
): Promise<RenderedPageCapture | null> {
  const validated = validatePublicUrl(rawUrl);

  // 1. Preferred path: Playwright headless Chromium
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

      // Intercept ALL CSS stylesheets directly over the network (100% CORS-proof!)
      const interceptedSheets: Array<{ href: string; css: string }> = [];
      const seenSheetUrls = new Set<string>();
      page.on("response", (res) => {
        if (interceptedSheets.length >= 18) return;
        const url = res.url();
        if (seenSheetUrls.has(url)) return;
        const ct = (res.headers()["content-type"] || "").toLowerCase();
        const isCss =
          ct.includes("text/css") ||
          /\.css(\?|$)/i.test(url) ||
          /fonts\.googleapis\.com\/css/i.test(url);
        if (!isCss || res.status() >= 400) return;
        seenSheetUrls.add(url);
        res
          .text()
          .then((css) => {
            if (css && css.length <= 800_000) {
              interceptedSheets.push({ href: url, css });
            }
          })
          .catch(() => {});
      });

      await page.goto(validated.toString(), {
        waitUntil: "domcontentloaded",
        timeout: 16_000,
      });

      // Wait for web fonts + hydration + hero settling
      await Promise.race([
        page.evaluate(() => document.fonts?.ready).catch(() => {}),
        page.waitForTimeout(3200),
      ]);
      await page.waitForTimeout(1200);

      // Decline cookie consent banners (OneTrust, Cookiebot, Didomi, Usercentrics, generic)
      const rejectSelectors = [
        "#onetrust-reject-all-handler",
        "#CybotCookiebotDialogBodyButtonDecline",
        "#didomi-notice-disagree-button",
        "button[data-testid*='reject' i]",
        "button[data-testid*='decline' i]",
        "button[id*='reject' i]",
        "button[id*='decline' i]",
        "button[class*='reject' i]",
        "button[class*='decline' i]",
      ];
      let dismissed = false;
      for (const sel of rejectSelectors) {
        try {
          const btn = page.locator(sel).first();
          if (await btn.isVisible({ timeout: 250 })) {
            await btn.click({ timeout: 1000 });
            dismissed = true;
            break;
          }
        } catch {
          // continue checking other CMP selectors
        }
      }

      if (!dismissed) {
        try {
          const clickedByText = await page.evaluate(() => {
            const rejectRx =
              /^(reject all|decline all|decline|deny all|deny|reject|necessary only|essential only|only necessary|only essential|refuse all|continue without accepting|save & exit)$/i;
            const candidates = Array.from(
              document.querySelectorAll("button, a[role='button'], [role='button']")
            );
            for (const el of candidates) {
              const text = (el.textContent || "").replace(/\s+/g, " ").trim();
              if (!rejectRx.test(text)) continue;
              const rect = el.getBoundingClientRect();
              if (rect.width > 0 && rect.height > 0) {
                (el as HTMLElement).click();
                return true;
              }
            }
            return false;
          });
          if (clickedByText) dismissed = true;
        } catch {
          // ignore
        }
      }

      if (dismissed) {
        await page.waitForTimeout(500);
      }

      // Hide any lingering fixed cookie/consent overlays
      await page
        .evaluate(() => {
          const overlaySelectors = [
            "#onetrust-banner-sdk",
            "#onetrust-consent-sdk",
            "#CybotCookiebotDialog",
            "#CybotCookiebotDialogBodyUnderlay",
            "#didomi-host",
            "#usercentrics-root",
            "[id*='cookie-banner' i]",
            "[id*='cookie-consent' i]",
            "[class*='cookie-banner' i]",
            "[class*='cookie-consent' i]",
            "[class*='consent-banner' i]",
            "[aria-label*='cookie' i][role='dialog']",
          ];
          for (const sel of overlaySelectors) {
            document.querySelectorAll(sel).forEach((el) => {
              (el as HTMLElement).style.setProperty("display", "none", "important");
            });
          }
        })
        .catch(() => {});

      // Collect inline <style> blocks + verified loaded fonts from document.fonts
      const domCssMeta = await page
        .evaluate(() => {
          const inlineStyles = Array.from(document.querySelectorAll("style"))
            .map((s) => s.textContent || "")
            .filter((t) => t.length > 0 && t.length <= 400_000);

          const loadedFontsSet = new Set<string>();
          try {
            document.fonts?.forEach((ff) => {
              if (ff.status === "loaded" && ff.family) {
                const clean = ff.family.replace(/^['"]|['"]$/g, "").trim();
                if (clean) loadedFontsSet.add(clean);
              }
            });
          } catch {
            // ignore
          }

          return {
            inlineStyles,
            loadedFonts: [...loadedFontsSet].slice(0, 12),
          };
        })
        .catch(() => ({ inlineStyles: [] as string[], loadedFonts: [] as string[] }));

      // Combine network-intercepted stylesheets + inline <style> blocks (100% CORS-free!)
      const allSheets = [
        ...interceptedSheets,
        ...domCssMeta.inlineStyles.map((css) => ({ href: page.url(), css })),
      ];
      const parsedSheets = parseInterceptedStylesheets(
        allSheets,
        domCssMeta.loadedFonts
      );

      // Deep DOM Visual DNA extraction (runs in page context)
      const domDna = await page.evaluate(() => {
        const rgbToHex = (raw: string): string | null => {
          if (!raw) return null;
          const m = raw.match(
            /rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*([\d.]+))?\s*\)/i
          );
          if (!m) return null;
          const a = m[4] !== undefined ? parseFloat(m[4]) : 1;
          if (a < 0.08) return null;
          const r = Math.max(0, Math.min(255, Math.round(parseFloat(m[1]))));
          const g = Math.max(0, Math.min(255, Math.round(parseFloat(m[2]))));
          const b = Math.max(0, Math.min(255, Math.round(parseFloat(m[3]))));
          return (
            "#" +
            [r, g, b]
              .map((v) => v.toString(16).padStart(2, "0"))
              .join("")
              .toUpperCase()
          );
        };

        const isVisible = (el: Element): boolean => {
          const rect = el.getBoundingClientRect();
          const cs = window.getComputedStyle(el);
          return (
            rect.width > 8 &&
            rect.height > 8 &&
            cs.display !== "none" &&
            cs.visibility !== "hidden" &&
            parseFloat(cs.opacity || "1") > 0.1
          );
        };

        const isTransparent = (bg: string) =>
          !bg || bg === "rgba(0, 0, 0, 0)" || bg === "transparent";

        const measure = (el: Element, label: string): ComputedElementStyle => {
          const cs = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          const bgImg =
            cs.backgroundImage &&
            cs.backgroundImage !== "none" &&
            /gradient\(/i.test(cs.backgroundImage)
              ? cs.backgroundImage.slice(0, 220)
              : undefined;
          const border =
            cs.borderTopWidth && cs.borderTopWidth !== "0px"
              ? `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`
              : undefined;
          const transition =
            cs.transition &&
            cs.transition !== "all 0s ease 0s" &&
            cs.transition !== "none"
              ? cs.transition.slice(0, 120)
              : undefined;

          return {
            tag: label,
            backgroundColor: cs.backgroundColor,
            backgroundImage: bgImg,
            color: cs.color,
            fontFamily: cs.fontFamily,
            fontSize: cs.fontSize,
            fontWeight: cs.fontWeight,
            lineHeight: cs.lineHeight,
            letterSpacing: cs.letterSpacing,
            textTransform:
              cs.textTransform && cs.textTransform !== "none"
                ? cs.textTransform
                : undefined,
            padding: cs.padding !== "0px" ? cs.padding : undefined,
            gap: cs.gap && cs.gap !== "normal" && cs.gap !== "0px" ? cs.gap : undefined,
            height: rect.height > 0 ? `${Math.round(rect.height)}px` : undefined,
            border,
            borderRadius: cs.borderRadius,
            boxShadow: cs.boxShadow,
            backdropFilter:
              cs.backdropFilter && cs.backdropFilter !== "none"
                ? cs.backdropFilter
                : undefined,
            maxWidth:
              cs.maxWidth && cs.maxWidth !== "none" ? cs.maxWidth : undefined,
            transition,
          };
        };

        // Prune a real DOM node into a clean semantic structural skeleton (for componentBlueprints)
        const pruneDomSkeleton = (root: Element, maxDepth = 3): string => {
          const walk = (node: Node, depth: number): string => {
            if (node.nodeType === Node.TEXT_NODE) {
              const t = (node.textContent || "").replace(/\s+/g, " ").trim();
              return t ? t.slice(0, 64) : "";
            }
            if (node.nodeType !== Node.ELEMENT_NODE) return "";
            const el = node as Element;
            const tag = el.tagName.toLowerCase();
            if (["script", "style", "noscript", "iframe", "template"].includes(tag)) {
              return "";
            }
            if (tag === "svg") {
              const r = el.getBoundingClientRect();
              return `<svg width="${Math.round(r.width || 16)}" height="${Math.round(r.height || 16)}" data-icon="true"></svg>`;
            }
            if (tag === "img") {
              const alt = (el.getAttribute("alt") || "").slice(0, 32);
              return `<img alt="${alt}" />`;
            }
            const roleAttr = el.getAttribute("role");
            const typeAttr = el.getAttribute("type");
            const attrs: string[] = [];
            if (roleAttr) attrs.push(`role="${roleAttr}"`);
            if (typeAttr && tag === "input") attrs.push(`type="${typeAttr}"`);
            if (tag === "input") {
              const ph = (el.getAttribute("placeholder") || "").slice(0, 40);
              if (ph) attrs.push(`placeholder="${ph}"`);
            }
            const attrStr = attrs.length ? " " + attrs.join(" ") : "";
            if (depth >= maxDepth) {
              const txt = (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 64);
              return txt ? `<${tag}${attrStr}>${txt}</${tag}>` : `<${tag}${attrStr} />`;
            }
            const children = Array.from(el.childNodes)
              .slice(0, 8)
              .map((c) => walk(c, depth + 1))
              .filter(Boolean)
              .join("");
            if (!children && !["input", "hr", "br"].includes(tag)) return "";
            return `<${tag}${attrStr}>${children}</${tag}>`;
          };
          return walk(root, 0).slice(0, 680);
        };

        const summarizeStyle = (r: ReturnType<typeof measure>): string => {
          return [
            !isTransparent(r.backgroundColor) ? `bg:${r.backgroundColor}` : null,
            r.backgroundImage ? `bg-img:${r.backgroundImage}` : null,
            `color:${r.color}`,
            `font:${r.fontWeight} ${r.fontSize}/${r.lineHeight} ${r.fontFamily.split(",")[0]}`,
            r.letterSpacing && r.letterSpacing !== "normal" ? `tracking:${r.letterSpacing}` : null,
            r.padding ? `pad:${r.padding}` : null,
            r.border ? `border:${r.border}` : null,
            r.borderRadius && r.borderRadius !== "0px" ? `radius:${r.borderRadius}` : null,
            r.boxShadow && r.boxShadow !== "none" ? `shadow:${r.boxShadow.slice(0, 120)}` : null,
            r.gap ? `gap:${r.gap}` : null,
            r.backdropFilter ? `blur:${r.backdropFilter}` : null,
          ]
            .filter(Boolean)
            .join(" | ");
        };

        // 1. Pixel-Area Weighted Palette + Observed Computed Gradients
        const areaMap = new Map<string, { area: number; role: string }>();
        const observedGradients = new Set<string>();
        const bodyCs = window.getComputedStyle(document.body);
        const bodyBgHex = rgbToHex(bodyCs.backgroundColor) || "#FFFFFF";
        areaMap.set(`${bodyBgHex}|canvas`, { area: 1440 * 900 * 0.6, role: "canvas" });

        const sampledNodes = Array.from(
          document.querySelectorAll(
            "header, nav, main, section, article, footer, h1, h2, h3, p, button, a, input, [class*='card' i], [class*='pill' i], [class*='badge' i]"
          )
        ).slice(0, 520);

        for (const el of sampledNodes) {
          if (!isVisible(el)) continue;
          const rect = el.getBoundingClientRect();
          const area = Math.min(rect.width * rect.height, 1440 * 1200);
          const cs = window.getComputedStyle(el);

          if (cs.backgroundImage && /gradient\(/i.test(cs.backgroundImage)) {
            const g = cs.backgroundImage.replace(/\s+/g, " ").trim();
            if (g.length <= 220 && observedGradients.size < 10) {
              observedGradients.add(g);
            }
          }

          const bgHex = rgbToHex(cs.backgroundColor);
          if (bgHex) {
            const tag = el.tagName.toLowerCase();
            const isCta =
              tag === "button" ||
              (tag === "a" &&
                (rect.height >= 30 && rect.height <= 64 && rect.width <= 320));
            const role = isCta
              ? "accent"
              : tag === "section" || tag === "footer" || tag === "header"
                ? "section"
                : "surface";
            const key = `${bgHex}|${role}`;
            const prev = areaMap.get(key);
            const weight = isCta ? area * 4 : area;
            areaMap.set(key, { area: (prev?.area || 0) + weight, role });
          }

          const txtHex = rgbToHex(cs.color);
          if (txtHex && ["h1", "h2", "h3", "p", "a", "button"].includes(el.tagName.toLowerCase())) {
            const key = `${txtHex}|text`;
            const prev = areaMap.get(key);
            areaMap.set(key, { area: (prev?.area || 0) + area * 0.15, role: "text" });
          }
        }

        // Collapse by hex keeping dominant role
        const hexTotals = new Map<string, { area: number; role: string }>();
        let grandTotalArea = 0;
        for (const [k, v] of areaMap.entries()) {
          const hex = k.split("|")[0];
          grandTotalArea += v.area;
          const existing = hexTotals.get(hex);
          if (!existing || v.area > existing.area) {
            hexTotals.set(hex, {
              area: (existing?.area || 0) + v.area,
              role: v.role,
            });
          } else {
            existing.area += v.area;
          }
        }
        const areaWeightedPalette = [...hexTotals.entries()]
          .sort((a, b) => b[1].area - a[1].area)
          .slice(0, 8)
          .map(([hex, info]) => ({
            hex,
            role: info.role,
            areaPct: Math.max(1, Math.round((info.area / Math.max(1, grandTotalArea)) * 100)),
          }));

        // 2. Vertical Section Band Rhythm + Strategic Scroll Targets
        const sectionEls = Array.from(
          document.querySelectorAll("main > section, main > div, body > section, footer")
        ).filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width >= 900 && r.height >= 160 && isVisible(el);
        });

        const surfaceBands: Array<{
          index: number;
          backgroundColor: string;
          backgroundImage?: string;
          textColor: string;
          padding: string;
          layout: string;
          topY: number;
          isDarkOrGradient: boolean;
          hasCards: boolean;
        }> = [];

        const isDarkRgb = (rgb: string): boolean => {
          const m = rgb.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
          if (!m) return false;
          const lum = (0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3]) / 255;
          return lum < 0.35;
        };

        for (const el of sectionEls.slice(0, 12)) {
          const cs = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          const topY = Math.round(rect.top + window.scrollY);
          if (surfaceBands.some((b) => Math.abs(b.topY - topY) < 120)) continue;
          const bgGrad =
            cs.backgroundImage && /gradient\(/i.test(cs.backgroundImage)
              ? cs.backgroundImage.slice(0, 200)
              : undefined;
          const effectiveBg = isTransparent(cs.backgroundColor)
            ? bodyCs.backgroundColor
            : cs.backgroundColor;
          const hasH1 = Boolean(el.querySelector("h1"));
          const gridKids = el.querySelectorAll("article, [class*='card' i]").length;
          const layout = hasH1
            ? cs.textAlign === "center"
              ? "hero-centered"
              : "hero-split"
            : gridKids >= 3
              ? "card-grid"
              : el.tagName.toLowerCase() === "footer"
                ? "footer"
                : "feature-band";
          surfaceBands.push({
            index: surfaceBands.length,
            backgroundColor: effectiveBg,
            backgroundImage: bgGrad,
            textColor: cs.color,
            padding: `${cs.paddingTop} ${cs.paddingRight} ${cs.paddingBottom} ${cs.paddingLeft}`,
            layout,
            topY,
            isDarkOrGradient: Boolean(bgGrad) || isDarkRgb(effectiveBg),
            hasCards: gridKids >= 2,
          });
          if (surfaceBands.length >= 8) break;
        }

        const midSectionY =
          surfaceBands.find((b) => b.topY >= 600 && b.hasCards)?.topY ??
          surfaceBands.find((b) => b.topY >= 700 && b.topY <= 2200)?.topY ??
          950;
        const contrastBandY =
          surfaceBands.find(
            (b) => b.topY >= 900 && Math.abs(b.topY - midSectionY) >= 500 && b.isDarkOrGradient
          )?.topY ??
          surfaceBands.find(
            (b) => b.topY >= midSectionY + 700 && b.layout !== "footer"
          )?.topY ??
          null;

        // 3. Smart Role-Scored Element Picking (fixes naive pickFirstVisible!)
        const pickLargestVisible = (selector: string, label: string) => {
          const els = Array.from(document.querySelectorAll(selector)).filter((el) => {
            const txt = (el.textContent || "").trim();
            return txt.length >= 2 && isVisible(el);
          });
          if (!els.length) return null;
          els.sort((a, b) => {
            const fa = parseFloat(window.getComputedStyle(a).fontSize || "0");
            const fb = parseFloat(window.getComputedStyle(b).fontSize || "0");
            return fb - fa;
          });
          return { el: els[0], recipe: measure(els[0], label) };
        };

        const bodyHit = { el: document.body, recipe: measure(document.body, "body") };
        const headerEl = Array.from(
          document.querySelectorAll(
            "header, nav, [role='banner'], [role='navigation'], [class*='navbar' i], [class*='nav_wrap' i], [class*='header' i]"
          )
        ).find((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.top < 180 &&
            r.width >= 600 &&
            r.height >= 40 &&
            r.height <= 140 &&
            isVisible(el)
          );
        });
        const headerHit = headerEl
          ? { el: headerEl, recipe: measure(headerEl, "header") }
          : null;

        const h1Hit = pickLargestVisible("h1", "h1");
        const h2Hit = pickLargestVisible("h2", "h2");
        const h3Hit = pickLargestVisible("h3", "h3");

        const bodyCopyEl = Array.from(document.querySelectorAll("main p, section p, p")).find(
          (el) => {
            const txt = (el.textContent || "").trim();
            const fs = parseFloat(window.getComputedStyle(el).fontSize || "0");
            return txt.length >= 45 && fs >= 14 && fs <= 22 && isVisible(el);
          }
        );
        const bodyCopyHit = bodyCopyEl
          ? { el: bodyCopyEl, recipe: measure(bodyCopyEl, "body_copy") }
          : null;

        const navLinkEl = Array.from(
          document.querySelectorAll("header a, nav a, [role='banner'] a, [class*='navbar' i] a")
        ).find((el) => {
          const txt = (el.textContent || "").trim();
          const r = el.getBoundingClientRect();
          return (
            txt.length >= 3 &&
            txt.length <= 22 &&
            r.height >= 16 &&
            r.height <= 48 &&
            isVisible(el)
          );
        });
        const navLinkHit = navLinkEl
          ? { el: navLinkEl, recipe: measure(navLinkEl, "nav_link") }
          : null;

        // Hero announcement pill / banner bar
        const pillCandidates = Array.from(
          document.querySelectorAll(
            "main a, section a, [class*='pill' i], [class*='badge' i], [class*='announcement' i], [class*='banner' i], [class*='eyebrow' i], [class*='tag' i]"
          )
        ).filter((el) => {
          if (!isVisible(el)) return false;
          const r = el.getBoundingClientRect();
          const cs = window.getComputedStyle(el);
          const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
          const rad = parseFloat(cs.borderRadius || "0");
          const hasSurfaceOrBorder =
            !isTransparent(cs.backgroundColor) ||
            (cs.borderTopWidth && cs.borderTopWidth !== "0px") ||
            (cs.borderBottomWidth && cs.borderBottomWidth !== "0px");
          const isTopBanner = r.top < 80 && r.height >= 28 && r.height <= 64 && r.width >= 600;
          const isInlinePill =
            r.top + window.scrollY < 1100 &&
            r.height >= 20 &&
            r.height <= 48 &&
            r.width >= 70 &&
            r.width <= 540 &&
            rad >= 12;
          return (
            txt.length >= 6 &&
            txt.length <= 140 &&
            hasSurfaceOrBorder &&
            (isInlinePill || isTopBanner)
          );
        });
        const pillEl = pillCandidates[0] || null;
        const pillHit = pillEl
          ? { el: pillEl, recipe: measure(pillEl, "announcement_pill") }
          : null;

        // Primary & Secondary CTA buttons (prefer above-the-fold Hero/Main CTAs)
        const ctaCandidates = Array.from(
          document.querySelectorAll(
            "main button, main a, section button, section a[class*='btn' i], section a[class*='button' i], header a[class*='btn' i], header a[class*='button' i], header button"
          )
        )
          .filter((el) => {
            if (el === pillEl || !isVisible(el)) return false;
            const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
            const r = el.getBoundingClientRect();
            const cs = window.getComputedStyle(el);
            const hasBtnBox =
              r.height >= 34 &&
              r.height <= 68 &&
              r.width >= 72 &&
              r.width <= 380 &&
              (!isTransparent(cs.backgroundColor) ||
                (cs.borderTopWidth && cs.borderTopWidth !== "0px") ||
                /gradient\(/i.test(cs.backgroundImage || ""));
            return txt.length >= 2 && txt.length <= 36 && hasBtnBox;
          })
          .sort((a, b) => {
            const ra = a.getBoundingClientRect();
            const rb = b.getBoundingClientRect();
            const aInHero = ra.top + window.scrollY < 950 ? 0 : 1;
            const bInHero = rb.top + window.scrollY < 950 ? 0 : 1;
            return aInHero - bInHero || ra.top - rb.top;
          });

        let primaryCtaHit: { el: Element; recipe: ReturnType<typeof measure> } | null = null;
        let secondaryCtaHit: { el: Element; recipe: ReturnType<typeof measure> } | null = null;

        for (const el of ctaCandidates) {
          const cs = window.getComputedStyle(el);
          const bgHex = rgbToHex(cs.backgroundColor);
          const isChromaticOrDarkFill =
            /gradient\(/i.test(cs.backgroundImage || "") ||
            (bgHex !== null && bgHex !== "#FFFFFF" && bgHex !== "#FAFAFA" && bgHex !== "#F9FAFB");
          if (!primaryCtaHit && isChromaticOrDarkFill) {
            primaryCtaHit = { el, recipe: measure(el, "primary_cta") };
          } else if (
            !secondaryCtaHit &&
            primaryCtaHit &&
            cs.backgroundColor !== primaryCtaHit.recipe.backgroundColor
          ) {
            secondaryCtaHit = { el, recipe: measure(el, "secondary_cta") };
          }
          if (primaryCtaHit && secondaryCtaHit) break;
        }
        if (!primaryCtaHit && ctaCandidates[0]) {
          primaryCtaHit = {
            el: ctaCandidates[0],
            recipe: measure(ctaCandidates[0], "primary_cta"),
          };
        }

        // Feature Cards (light card + optional dark/tinted card — Webflow/Framer div grids included)
        const cardCandidates = Array.from(
          document.querySelectorAll(
            "main article, section article, section [class*='card' i], section [class*='bento' i], section [class*='panel' i], section [class*='feature' i], section [class*='tile' i], main [class*='card' i], main div[class*='item' i], main li"
          )
        ).filter((el) => {
          if (!isVisible(el)) return false;
          const r = el.getBoundingClientRect();
          const cs = window.getComputedStyle(el);
          const rad = parseFloat(cs.borderRadius || "0");
          const hasSurface =
            (cs.borderTopWidth && cs.borderTopWidth !== "0px") ||
            (cs.boxShadow && cs.boxShadow !== "none") ||
            /gradient\(/i.test(cs.backgroundImage || "") ||
            (rad >= 8 &&
              !isTransparent(cs.backgroundColor) &&
              cs.backgroundColor !== bodyCs.backgroundColor);
          const hasContent = (el.textContent || "").trim().length >= 25;
          return (
            r.width >= 210 &&
            r.width <= 760 &&
            r.height >= 140 &&
            r.height <= 760 &&
            hasSurface &&
            hasContent
          );
        });
        const cardHit = cardCandidates[0]
          ? { el: cardCandidates[0], recipe: measure(cardCandidates[0], "card") }
          : null;
        const altCardEl = cardCandidates.find(
          (el) =>
            cardHit &&
            el !== cardHit.el &&
            (window.getComputedStyle(el).backgroundColor !== cardHit.recipe.backgroundColor ||
              /gradient\(/i.test(window.getComputedStyle(el).backgroundImage || ""))
        );
        const altCardHit = altCardEl
          ? { el: altCardEl, recipe: measure(altCardEl, "card_variant") }
          : null;

        const inputEl = Array.from(
          document.querySelectorAll("input:not([type='hidden']):not([type='checkbox']):not([type='radio']), textarea")
        ).find((el) => isVisible(el));
        const inputHit = inputEl ? { el: inputEl, recipe: measure(inputEl, "input") } : null;

        // Tag interactive elements for Playwright live .hover() probing
        const probeTargets: string[] = [];
        const tagProbe = (hit: { el: Element } | null, name: string) => {
          if (!hit) return;
          hit.el.setAttribute("data-designner-probe", name);
          probeTargets.push(name);
        };
        tagProbe(primaryCtaHit, "primary_cta");
        tagProbe(secondaryCtaHit, "secondary_cta");
        tagProbe(cardHit, "card");

        // 4. Radius scale mapped by semantic role
        const radiusScale: Array<{ value: string; usage: string }> = [];
        const pushRad = (val: string | undefined, usage: string) => {
          if (!val || val === "0px") return;
          const clean = val.split(" ")[0];
          const existing = radiusScale.find((x) => x.value === clean);
          if (existing) {
            if (!existing.usage.includes(usage)) existing.usage += `, ${usage}`;
          } else {
            radiusScale.push({ value: clean, usage });
          }
        };
        pushRad(primaryCtaHit?.recipe.borderRadius, "primary buttons");
        pushRad(secondaryCtaHit?.recipe.borderRadius, "secondary buttons");
        pushRad(inputHit?.recipe.borderRadius, "inputs");
        pushRad(cardHit?.recipe.borderRadius, "cards");
        pushRad(altCardHit?.recipe.borderRadius, "feature panels");
        pushRad(pillHit?.recipe.borderRadius, "pills & badges");

        // 5. Spacing & Layout Rhythm
        const containerMaxWidths: string[] = [];
        document.querySelectorAll("main > *, section > div, header > div").forEach((el) => {
          const mw = window.getComputedStyle(el).maxWidth;
          if (mw && mw !== "none" && /^\d+(?:\.\d+)?px$/.test(mw)) {
            const px = parseFloat(mw);
            if (px >= 960 && px <= 1600) containerMaxWidths.push(mw);
          }
        });
        const mostCommon = (arr: string[]): string | undefined => {
          if (!arr.length) return undefined;
          const counts = new Map<string, number>();
          for (const v of arr) counts.set(v, (counts.get(v) || 0) + 1);
          return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
        };

        const sectionPaddings = surfaceBands
          .map((b) => b.padding.split(" ")[0])
          .filter((p) => parseFloat(p) >= 32);

        const gridGaps: string[] = [];
        document.querySelectorAll("main [class*='grid' i], section div").forEach((el) => {
          const cs = window.getComputedStyle(el);
          if (
            (cs.display === "grid" || cs.display === "flex") &&
            cs.gap &&
            cs.gap !== "normal" &&
            cs.gap !== "0px" &&
            parseFloat(cs.gap) >= 8 &&
            parseFloat(cs.gap) <= 64
          ) {
            gridGaps.push(cs.gap);
          }
        });

        const spacingRhythm = {
          baseUnitPx: 8,
          containerMaxWidth: mostCommon(containerMaxWidths),
          headerHeight: headerHit?.recipe.height,
          sectionPaddingY: mostCommon(sectionPaddings),
          cardPadding: cardHit?.recipe.padding,
          gridGap: mostCommon(gridGaps),
        };

        // 6. Pruned Canonical Component Blueprints
        const componentBlueprints: ComponentBlueprint[] = [];
        const pushBlueprint = (
          hit: { el: Element; recipe: ReturnType<typeof measure> } | null,
          role: string,
          label: string
        ) => {
          if (!hit) return;
          const htmlSnippet = pruneDomSkeleton(hit.el, 3);
          if (!htmlSnippet) return;
          componentBlueprints.push({
            role,
            label,
            htmlSnippet,
            cssSummary: summarizeStyle(hit.recipe),
          });
        };
        pushBlueprint(headerHit, "header", "Top Navigation Bar");
        pushBlueprint(pillHit, "announcement_pill", "Hero Announcement Pill / Badge");
        pushBlueprint(primaryCtaHit, "primary_cta", "Primary CTA Button");
        pushBlueprint(secondaryCtaHit, "secondary_cta", "Secondary CTA Button");
        pushBlueprint(cardHit, "card", "Feature / Content Card");
        pushBlueprint(altCardHit, "card_variant", "Secondary / Dark Feature Card");
        pushBlueprint(inputHit, "input", "Form Input Field");

        // 7. Rendered inline SVG logo fallback (for JS-rendered SPA headers)
        let renderedLogoSvg: string | null = null;
        const logoSvgEl = document.querySelector(
          "header a[href='/'] svg, header a[aria-label*='home' i] svg, header svg[class*='logo' i], nav a[href='/'] svg"
        );
        if (logoSvgEl) {
          const r = logoSvgEl.getBoundingClientRect();
          const outer = logoSvgEl.outerHTML;
          if (r.width >= 36 && r.height >= 14 && outer.length <= 18_000) {
            renderedLogoSvg = outer;
          }
        }

        const recipes = [
          bodyHit?.recipe,
          headerHit?.recipe,
          navLinkHit?.recipe,
          pillHit?.recipe,
          h1Hit?.recipe,
          h2Hit?.recipe,
          h3Hit?.recipe,
          bodyCopyHit?.recipe,
          primaryCtaHit?.recipe,
          secondaryCtaHit?.recipe,
          cardHit?.recipe,
          altCardHit?.recipe,
          inputHit?.recipe,
        ].filter((x): x is NonNullable<typeof x> => Boolean(x));

        return {
          recipes,
          areaWeightedPalette,
          observedGradients: [...observedGradients],
          surfaceBands: surfaceBands.map(({ index, backgroundColor, backgroundImage, textColor, padding, layout }) => ({
            index,
            backgroundColor,
            backgroundImage,
            textColor,
            padding,
            layout,
          })),
          radiusScale,
          spacingRhythm,
          componentBlueprints,
          probeTargets,
          midSectionY,
          contrastBandY,
          renderedLogoSvg,
        };
      });

      // 4. Live Hover State Capture on tagged elements
      for (const probeName of domDna.probeTargets) {
        try {
          const loc = page.locator(`[data-designner-probe="${probeName}"]`).first();
          if (!(await loc.isVisible({ timeout: 500 }))) continue;
          const before = await loc.evaluate((el) => {
            const cs = window.getComputedStyle(el);
            return {
              bg: cs.backgroundColor,
              color: cs.color,
              borderColor: cs.borderTopColor,
              shadow: cs.boxShadow,
              transform: cs.transform,
            };
          });
          await loc.hover({ force: true, timeout: 1200 });
          await page.waitForTimeout(220);
          const after = await loc.evaluate((el) => {
            const cs = window.getComputedStyle(el);
            return {
              bg: cs.backgroundColor,
              color: cs.color,
              borderColor: cs.borderTopColor,
              shadow: cs.boxShadow,
              transform: cs.transform,
            };
          });

          const recipe = domDna.recipes.find((r) => r.tag === probeName);
          const diffs: string[] = [];
          if (recipe) {
            if (after.bg !== before.bg) {
              recipe.hoverBackgroundColor = after.bg;
              diffs.push(`bg:${after.bg}`);
            }
            if (after.color !== before.color) {
              recipe.hoverColor = after.color;
              diffs.push(`color:${after.color}`);
            }
            if (after.borderColor !== before.borderColor) {
              recipe.hoverBorderColor = after.borderColor;
              diffs.push(`border:${after.borderColor}`);
            }
            if (after.shadow !== before.shadow) {
              recipe.hoverBoxShadow = after.shadow.slice(0, 140);
              diffs.push(`shadow:${after.shadow.slice(0, 80)}`);
            }
            if (after.transform !== before.transform && after.transform !== "none") {
              recipe.hoverTransform = after.transform;
              diffs.push(`transform:${after.transform}`);
            }
          }
          if (diffs.length > 0) {
            const bp = domDna.componentBlueprints.find((b) => b.role === probeName);
            if (bp) bp.hoverSummary = diffs.join(" | ");
          }
        } catch {
          // hover capture is best-effort
        }
      }

      // Reset mouse & scroll to top cleanly before taking reference screenshots
      await page.mouse.move(0, 0).catch(() => {});
      await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
      await page.waitForTimeout(250);

      const renderedTitle = await page.title().catch(() => undefined);

      // 5a. Capture above-the-fold Hero screenshot
      const heroBuf = await page.screenshot({
        type: "jpeg",
        quality: 84,
        fullPage: false,
      });
      const heroB64 = heroBuf.toString("base64");

      // 5b. Capture mid-page Cards/Feature section screenshot
      let sectionScreenshot: InlineImagePart | null = null;
      let sectionPreviewDataUrl: string | null = null;
      let contrastBandScreenshot: InlineImagePart | null = null;
      let contrastBandPreviewDataUrl: string | null = null;

      try {
        const docHeight = await page.evaluate(() => document.body.scrollHeight);
        if (docHeight > 1300) {
          const y1 = Math.min(Math.max(700, domDna.midSectionY), docHeight - 900);
          await page.evaluate((y) => window.scrollTo(0, y), y1);
          await page.waitForTimeout(650);
          const secBuf = await page.screenshot({
            type: "jpeg",
            quality: 80,
            fullPage: false,
          });
          const secB64 = secBuf.toString("base64");
          sectionScreenshot = {
            mimeType: "image/jpeg",
            base64Data: secB64,
            label: `Live Website Mid-Page Sections & Cards (${validated.hostname}, 1440x900)`,
          };
          sectionPreviewDataUrl = `data:image/jpeg;base64,${secB64}`;

          // 5c. Capture dark/gradient contrast band or lower showcase section
          const targetY2 =
            domDna.contrastBandY !== null
              ? domDna.contrastBandY
              : docHeight > 2600
                ? Math.round(docHeight * 0.58)
                : null;
          if (targetY2 !== null && Math.abs(targetY2 - y1) >= 450) {
            const y2 = Math.min(targetY2, docHeight - 900);
            await page.evaluate((y) => window.scrollTo(0, y), y2);
            await page.waitForTimeout(600);
            const bandBuf = await page.screenshot({
              type: "jpeg",
              quality: 78,
              fullPage: false,
            });
            const bandB64 = bandBuf.toString("base64");
            contrastBandScreenshot = {
              mimeType: "image/jpeg",
              base64Data: bandB64,
              label: `Live Website Contrast/Secondary Band (${validated.hostname}, 1440x900)`,
            };
            contrastBandPreviewDataUrl = `data:image/jpeg;base64,${bandB64}`;
          }
        }
      } catch {
        // optional scrolled captures
      }

      const combinedGradients = [
        ...new Set([...domDna.observedGradients, ...parsedSheets.gradients]),
      ].slice(0, 10);

      return {
        screenshot: {
          mimeType: "image/jpeg",
          base64Data: heroB64,
          label: `Live Website Hero Screenshot (${validated.hostname}, 1440x900)`,
        },
        sectionScreenshot,
        contrastBandScreenshot,
        previewDataUrl: `data:image/jpeg;base64,${heroB64}`,
        sectionPreviewDataUrl,
        contrastBandPreviewDataUrl,
        fontFaceCss: parsedSheets.fontFaceCss,
        loadedFonts: domCssMeta.loadedFonts,
        computedStyles: domDna.recipes,
        gradients: combinedGradients,
        surfaceBands: domDna.surfaceBands,
        radiusScale: domDna.radiusScale,
        spacingRhythm: domDna.spacingRhythm,
        componentBlueprints: domDna.componentBlueprints,
        areaWeightedPalette: domDna.areaWeightedPalette,
        capturedCssVariables: parsedSheets.cssVariables,
        renderedLogoSvg: domDna.renderedLogoSvg,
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
      fontFaceCss: "",
      loadedFonts: [],
      computedStyles: [],
      gradients: [],
      surfaceBands: [],
      radiusScale: [],
      componentBlueprints: [],
      areaWeightedPalette: [],
      capturedCssVariables: [],
    };
  } catch {
    return null;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Renders a self-contained HTML artifact inside headless Chromium so the Multimodal Critic
 * and Self-Critique Refinement Loop can inspect actual rendered pixels & DOM telemetry.
 */
export async function renderHtmlToScreenshot(
  html: string,
  label = "Rendered Generated HTML Artifact",
  viewport: { width: number; height: number } = { width: 1280, height: 860 }
): Promise<RenderedHtmlSnapshot | null> {
  if (!html || !/<[a-z][\s\S]*>/i.test(html)) return null;
  try {
    const pw = await import("playwright");
    const browser = await pw.chromium.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-gpu"],
    });
    try {
      const context = await browser.newContext({
        viewport,
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();

      // Block private/loopback network requests inside rendered HTML for safety
      await page.route("**/*", (route) => {
        const u = route.request().url();
        if (
          u.startsWith("data:") ||
          u.startsWith("about:") ||
          u.startsWith("blob:")
        ) {
          return route.continue();
        }
        try {
          validatePublicUrl(u);
          return route.continue();
        } catch {
          return route.abort();
        }
      });

      try {
        await page.setContent(html, {
          waitUntil: "load",
          timeout: 4500,
        });
      } catch {
        await page.waitForTimeout(300);
      }

      await Promise.race([
        page.evaluate(() => document.fonts?.ready).catch(() => {}),
        page.waitForTimeout(1800),
      ]);
      await page.waitForTimeout(180);

      const telemetry = await page.evaluate(() => {
        const loadedFontsSet = new Set<string>();
        try {
          document.fonts?.forEach((ff) => {
            if (ff.status === "loaded" && ff.family) {
              loadedFontsSet.add(ff.family.replace(/^['"]|['"]$/g, "").trim());
            }
          });
        } catch {
          // ignore
        }
        const docEl = document.documentElement;
        const body = document.body;
        const bodyCs = body ? window.getComputedStyle(body) : null;
        return {
          loadedFonts: [...loadedFontsSet],
          hasHorizontalOverflow:
            docEl.scrollWidth > window.innerWidth + 8,
          bodyHeight: Math.round(body?.scrollHeight || 0),
          renderedBg: bodyCs?.backgroundColor || "",
          visibleElementsCount: document.querySelectorAll(
            "header, nav, section, article, h1, h2, h3, p, a, button"
          ).length,
        };
      });

      const buf = await page.screenshot({
        type: "jpeg",
        quality: 84,
        fullPage: false,
      });
      const base64Data = buf.toString("base64");
      return {
        screenshot: {
          mimeType: "image/jpeg",
          base64Data,
          label,
        },
        dataUrl: `data:image/jpeg;base64,${base64Data}`,
        telemetry,
      };
    } finally {
      await browser.close();
    }
  } catch {
    return null;
  }
}
