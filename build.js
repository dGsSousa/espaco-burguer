// Gera a pasta dist/ (é ela que vai ao ar): JS/CSS minificados e SEM os arquivos internos (supabase/, LEIA-ME etc.)
const fs = require("fs"), path = require("path"), esbuild = require("esbuild");
const SKIP = new Set([".git", ".gitignore", "node_modules", "dist", "supabase", "LEIA-ME.md", "package.json", "package-lock.json", "build.js", "vercel.json"]);
const min = (code, loader) => esbuild.transformSync(code, { loader, minify: true }).code;
// Link preview (Open Graph/Twitter): em produção usa o domínio informado por SITE_URL ou o domínio da Vercel.
const SITE = (process.env.SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || "").trim()
  .replace(/^\/+|\/+$/g, "").replace(/^(?!https?:\/\/)/, "");
const absMeta = html => SITE ? html.replace(/(<meta (?:property="og:(?:url|image)"|name="twitter:image") content=")(\/[^"]*)(")/g,
  (m, a, u, b) => a + SITE + u + b) : html;
fs.rmSync("dist", { recursive: true, force: true });
(function copy(dir, out) {
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(dir)) {
    if (dir === "." && SKIP.has(f)) continue;
    const src = path.join(dir, f), dst = path.join(out, f), ext = path.extname(f);
    if (fs.statSync(src).isDirectory()) copy(src, dst);
    else if (ext === ".js" || ext === ".css") fs.writeFileSync(dst, min(fs.readFileSync(src, "utf8"), ext.slice(1)));
    else if (ext === ".html") fs.writeFileSync(dst, absMeta(fs.readFileSync(src, "utf8")
      .replace(/<script>([\s\S]*?)<\/script>/g, (m, js) => `<script>${min(js, "js")}</script>`)
      .replace(/<style>([\s\S]*?)<\/style>/g, (m, css) => `<style>${min(css, "css")}</style>`)));
    else fs.copyFileSync(src, dst);
  }
})(".", "dist");
console.log("dist/ gerado");
