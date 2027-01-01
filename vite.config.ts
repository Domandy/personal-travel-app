import { createReadStream, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";

/**
 * Serves the fonts, character maps and image decoders pdf.js loads on demand
 * (some tickets and scanned PDFs need them) from /pdfjs/.
 */
function pdfAssets(): Plugin {
  const root = join(import.meta.dirname, "node_modules/pdfjs-dist");
  const files = ["cmaps", "standard_fonts", "wasm", "iccs"].flatMap((dir) =>
    readdirSync(join(root, dir))
      .filter((f) => !f.startsWith("quickjs"))
      .map((f) => `${dir}/${f}`),
  );
  return {
    name: "pdf-assets",
    configureServer(server) {
      server.middlewares.use("/pdfjs", (req, res, next) => {
        const file = files.find((f) => `/${f}` === req.url?.split("?")[0]);
        if (!file) return next();
        if (basename(file).endsWith(".wasm")) res.setHeader("content-type", "application/wasm");
        createReadStream(join(root, file)).pipe(res);
      });
    },
    generateBundle() {
      if (this.environment.name !== "client") return;
      for (const f of files) this.emitFile({ type: "asset", fileName: `pdfjs/${f}`, source: readFileSync(join(root, f)) });
    },
  };
}

export default defineConfig({
  plugins: [pdfAssets(), react(), tailwindcss(), cloudflare()],
});
