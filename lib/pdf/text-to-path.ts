import fs from "fs";
import path from "path";
import * as opentypeModule from "opentype.js";

const parseFn =
  (opentypeModule as any).parse ||
  (opentypeModule as any).default?.parse ||
  (opentypeModule as any).default;

type FontType = "regular" | "bold" | "black" | "italic" | "serif-bold";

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
    totalWidth += font.getAdvanceWidth(text[i], fontSize) + (i < text.length - 1 ? letterSpacing : 0);
  }
  return totalWidth;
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

  // Measure widths
  let totalWidth = 0;
  const advances: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const adv = font.getAdvanceWidth(text[i], fontSize);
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
    const p = font.getPath(text[i], currX, y, fontSize);
    const d = p.toPathData(2);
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
