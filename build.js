// Gera a pasta dist/ (é ela que vai ao ar): JS/CSS minificados e SEM os arquivos internos (supabase/, LEIA-ME etc.)
const fs = require("fs"), path = require("path"), esbuild = require("esbuild");
const SKIP = new Set([".git", ".gitignore", "node_modules", "dist", "supabase", "LEIA-ME.md", "package.json", "package-lock.json", "build.js", "vercel.json"]);
const min = (code, loader) => esbuild.transformSync(code, { loader, minify: true }).code;
fs.rmSync("dist", { recursive: true, force: true });
(function copy(dir, out) {
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(dir)) {
    if (dir === "." && SKIP.has(f)) continue;
    const src = path.join(dir, f), dst = path.join(out, f), ext = path.extname(f);
    if (fs.statSync(src).isDirectory()) copy(src, dst);
    else if (ext === ".js" || ext === ".css") fs.writeFileSync(dst, min(fs.readFileSync(src, "utf8"), ext.slice(1)));
    else if (ext === ".html") fs.writeFileSync(dst, fs.readFileSync(src, "utf8")
      .replace(/<script>([\s\S]*?)<\/script>/g, (m, js) => `<script>${min(js, "js")}</script>`)
      .replace(/<style>([\s\S]*?)<\/style>/g, (m, css) => `<style>${min(css, "css")}</style>`));
    else fs.copyFileSync(src, dst);
  }
})(".", "dist");
console.log("dist/ gerado");
