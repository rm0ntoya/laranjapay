// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  // Force the deploy/server plugin to run outside the Lovable sandbox (e.g. Vercel CI)
  // and emit a Vercel-compatible build. Inside the Lovable sandbox this is ignored and
  // the Cloudflare preset is used automatically, so Lovable publishing keeps working.
  // Hashing de senha agora usa hash-wasm (WASM puro, sem binário nativo), então não
  // precisa mais de externalização de @node-rs/argon2 — bundla normal no SSR/cliente.
  nitro: {
    preset: "vercel",
    // undici (usado p/ ProxyAgent da Fixie) precisa de node:http2; se empacotado no
    // bundle, o http2 vira stub e quebra com "http2.connect is not a function".
    // Mantém external p/ carregar o pacote real em runtime.
    externals: { external: ["undici"] },
    rollupConfig: { external: ["undici", "node:http2"] },
  },
});
