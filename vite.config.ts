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
  nitro: {
    preset: "vercel",
    // @node-rs/argon2 ships a native .node binary; keep it out of the bundle (build).
    rollupConfig: {
      external: [/node-rs\/argon2/, /\.node$/],
    },
  },
  // @node-rs/argon2 is server-only (password/PIN hashing). Its package.json "browser"
  // field re-exports @node-rs/argon2-wasm32-wasi (not installed), so Vite's CLIENT dep
  // optimizer errors on it and corrupts the client bundle -> partial hydration (landing
  // sections below the fold stay invisible, no console error). Keep argon2 out of the
  // client optimizer and external on SSR.
  vite: {
    optimizeDeps: { exclude: ["@node-rs/argon2"] },
    ssr: { external: ["@node-rs/argon2"] },
  },
});
