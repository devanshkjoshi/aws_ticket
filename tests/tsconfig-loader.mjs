import module from "node:module";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const rootDir = process.cwd();

module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/cache" || specifier === "next/headers" || specifier === "next/server") {
      return nextResolve(`${specifier}.js`, context);
    }
    if (specifier.startsWith("@/")) {
      const rel = specifier.slice(2);
      const candidates = [
        path.join(rootDir, rel),
        path.join(rootDir, `${rel}.ts`),
        path.join(rootDir, `${rel}.tsx`),
        path.join(rootDir, rel, "index.ts"),
      ];
      for (const c of candidates) {
        if (fs.existsSync(c) && fs.statSync(c).isFile()) {
          return nextResolve(pathToFileURL(c).href, context);
        }
      }
    }
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL) {
      const parentPath = decodeURIComponent(new URL(context.parentURL).pathname);
      const base = path.resolve(path.dirname(parentPath), specifier);
      if (!fs.existsSync(base) || fs.statSync(base).isDirectory()) {
        for (const ext of [".ts", ".tsx", "/index.ts"]) {
          if (fs.existsSync(base + ext)) {
            return nextResolve(pathToFileURL(base + ext).href, context);
          }
        }
      }
    }
    return nextResolve(specifier, context);
  },
});
