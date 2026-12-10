import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  plugins: [{
    name: "puck-demo-assets",
    enforce: "pre",
    transform(code, id) {
      // The upstream template key uses Node Buffer. Keep its value identical
      // in the browser without bringing in a Node compatibility bundle.
      if (id === here("../apps/demo/config/index.tsx")) {
        return 'const Buffer = { from: (value) => ({ toString: () => btoa(String.fromCharCode(...new TextEncoder().encode(value))) }) };\n' + code;
      }
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "favicon.ico", source: readFileSync(here("../apps/demo/app/favicon.ico")) });
      this.emitFile({ type: "asset", fileName: "assets/Inter-OFL.txt", source: readFileSync(here("./src/fonts/OFL.txt")) });
    },
  }],
  resolve: {
    dedupe: ["@puckeditor/core", "react", "react-dom", "lucide-react", "classnames"],
    alias: [
      { find: /^@\/core(?:\/types)?$/, replacement: "@puckeditor/core" },
      { find: "@/core/lib/generate-id", replacement: here("./src/demo-id.ts") },
      { find: "@/core/lib", replacement: here("./src/demo-core.ts") },
      { find: "next/dynamic", replacement: here("./src/demo-dynamic.ts") },
      { find: "lucide-react/dynamicIconImports", replacement: here("./src/demo-icons.ts") },
    ],
  },
  esbuild: { jsx: "automatic" },
  build: { outDir: "web" },
});
