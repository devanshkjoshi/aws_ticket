import fs from "fs";
import path from "path";
import * as opentypeModule from "opentype.js";

const parseFn =
  (opentypeModule as any).parse ||
  (opentypeModule as any).default?.parse ||
  (opentypeModule as any).default;

export type FontType =
  | "regular"
  | "bold"
  | "black"
  | "italic"
  | "serif-bold"
  | "dm-sans-regular"
  | "dm-sans-bold"
  | "dm-mono"
  | "space-grotesk-bold";

const fontCache: Partial<Record<FontType, any>> = {};

function loadFont(type: FontType): any {
  if (fontCache[type]) {
    return fontCache[type]!;
  }

  const fileMap: Record<FontType, string> = {
    regular: "Arial-Regular.ttf",
    bold: "Arial-Bold.ttf",
    black: "Arial-Black.ttf",
    italic: "Georgia-Italic.ttf",
    "serif-bold": "Georgia-Bold.ttf",
    "dm-sans-regular": "DMSans-Regular.ttf",
    "dm-sans-bold": "DMSans-Bold.ttf",
    "dm-mono": "DMMono-Regular.ttf",
    "space-grotesk-bold": "SpaceGrotesk-Bold.ttf",
  };

  const filePath = path.join(process.cwd(), "fonts", fileMap[type]);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Font file not found: ${filePath}`);
  }

  const buf = fs.readFileSync(filePath);
  const font = parseFn(
    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  );

  fontCache[type] = font;
  return font;
}

export function getFontCenterOffsetRatio(type: FontType = "bold"): number {
  const font = loadFont(type);
  const asc = Number(font.ascender || 1400);
  const desc = Number(font.descender || -400);
  const units = Number(font.unitsPerEm || 2048);
  return (asc + desc) / (2 * units);
}

export function measureTextWidthPx(
  text: string,
  fontSize: number,
  type: FontType = "bold",
  letterSpacing = 0
): number {
  if (!text) return 0;
  const font = loadFont(type);
  let totalWidth = 0;
  for (let i = 0; i < text.length; i++) {
    const glyph = font.charToGlyph(text[i]);
    const advanceScale = fontSize / Number(font.unitsPerEm || 1000);
    totalWidth += Number(glyph.advanceWidth || 0) * advanceScale + (i < text.length - 1 ? letterSpacing : 0);
  }
  return totalWidth;
}

export function fitTextFontSize(
  text: string,
  maxWidth: number,
  initialFontSize: number,
  type: FontType = "bold",
  letterSpacing = 0,
  minFontSize = 11
): number {
  if (!text) return initialFontSize;
  const measured = measureTextWidthPx(text, initialFontSize, type, letterSpacing);
  if (measured <= maxWidth || measured <= 0) return initialFontSize;
  const ratio = maxWidth / measured;
  return Math.max(minFontSize, Number((initialFontSize * ratio).toFixed(2)));
}

/**
 * Word-wraps text cleanly against actual glyph widths so lines never exceed maxWidth.
 * Preserves explicit newline breaks (`\n`) entered in multi-line inputs.
 */
export function wrapTextByWidth(
  text: string,
  maxWidth: number,
  fontSize: number,
  type: FontType = "bold",
  letterSpacing = 0
): string[] {
  const rawParagraphs = (text || "").split(/\r?\n/);
  const lines: string[] = [];

  for (const para of rawParagraphs) {
    const clean = para.trim().replace(/[ \t]+/g, " ");
    if (!clean) continue;

    const words = clean.split(" ");
    let current = "";

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measureTextWidthPx(candidate, fontSize, type, letterSpacing) <= maxWidth) {
        current = candidate;
      } else if (current) {
        lines.push(current);
        if (measureTextWidthPx(word, fontSize, type, letterSpacing) <= maxWidth) {
          current = word;
        } else {
          // Long unspaced token fallback
          let chunk = "";
          for (const ch of word) {
            const next = chunk + ch;
            if (measureTextWidthPx(next, fontSize, type, letterSpacing) <= maxWidth) {
              chunk = next;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        }
      } else {
        let chunk = "";
        for (const ch of word) {
          const next = chunk + ch;
          if (measureTextWidthPx(next, fontSize, type, letterSpacing) <= maxWidth) {
            chunk = next;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      }
    }

    if (current) lines.push(current);
  }

  return lines;
}

export interface RenderTextPathOptions {
  text: string;
  x: number;
  y: number;
  fontSize: number;
  fontType?: FontType;
  align?: "left" | "center" | "right";
  letterSpacing?: number;
  fill?: string;
  filter?: string;
  opacity?: number;
}

/**
 * Converts any text string into a pure SVG <path> element.
 * Completely eliminates dependency on OS system fonts / fontconfig,
 * preventing any missing glyph boxes ("tofu") in serverless environments.
 */
const textPathCache = new Map<string, string>();
const MAX_TEXT_PATH_CACHE = 800;

function commandsToPathData(commands: any[]): string {
  let d = "";
  for (let i = 0; i < commands.length; i++) {
    const cmd = commands[i];
    if (cmd.type === "M") {
      d += `M${Number(cmd.x).toFixed(2)} ${Number(cmd.y).toFixed(2)}`;
    } else if (cmd.type === "L") {
      d += `L${Number(cmd.x).toFixed(2)} ${Number(cmd.y).toFixed(2)}`;
    } else if (cmd.type === "Q") {
      d += `Q${Number(cmd.x1).toFixed(2)} ${Number(cmd.y1).toFixed(2)} ${Number(cmd.x).toFixed(2)} ${Number(cmd.y).toFixed(2)}`;
    } else if (cmd.type === "C") {
      d += `C${Number(cmd.x1).toFixed(2)} ${Number(cmd.y1).toFixed(2)} ${Number(cmd.x2).toFixed(2)} ${Number(cmd.y2).toFixed(2)} ${Number(cmd.x).toFixed(2)} ${Number(cmd.y).toFixed(2)}`;
    } else if (cmd.type === "Z") {
      d += "Z";
    }
  }
  return d;
}

export function renderTextPath(options: RenderTextPathOptions): string {
  const {
    text,
    x,
    y,
    fontSize,
    fontType = "regular",
    align = "left",
    letterSpacing = 0,
    fill = "#ffffff",
    filter,
    opacity,
  } = options;

  if (!text || text.length === 0) return "";

  const cacheKey = `${fontType}|${fontSize}|${x}|${y}|${align}|${letterSpacing}|${fill}|${filter || ""}|${opacity ?? ""}|${text}`;
  const cached = textPathCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const font = loadFont(fontType);
  const advanceScale = fontSize / Number(font.unitsPerEm || 1000);

  // Measure widths using charToGlyph directly (avoids GSUB format 6/2 errors in some WOFF/TTF fonts)
  let totalWidth = 0;
  const advances: number[] = [];
  const glyphs: any[] = [];
  for (let i = 0; i < text.length; i++) {
    const g = font.charToGlyph(text[i]);
    glyphs.push(g);
    const adv = Number(g.advanceWidth || 0) * advanceScale;
    advances.push(adv);
    totalWidth += adv + (i < text.length - 1 ? letterSpacing : 0);
  }

  let currX =
    align === "center"
      ? x - totalWidth / 2
      : align === "right"
      ? x - totalWidth
      : x;

  let combinedPathData = "";

  for (let i = 0; i < text.length; i++) {
    const p = glyphs[i].getPath(currX, y, fontSize);
    const d = commandsToPathData(p.commands || []);
    if (d) {
      combinedPathData += " " + d;
    }
    currX += advances[i] + letterSpacing;
  }

  const filterAttr = filter ? ` filter="${filter}"` : "";
  const opacityAttr = opacity !== undefined ? ` opacity="${opacity}"` : "";

  const result = `<path d="${combinedPathData.trim()}" fill="${fill}"${filterAttr}${opacityAttr} />`;
  if (textPathCache.size >= MAX_TEXT_PATH_CACHE) {
    const firstKey = textPathCache.keys().next().value;
    if (firstKey) textPathCache.delete(firstKey);
  }
  textPathCache.set(cacheKey, result);
  return result;
}
