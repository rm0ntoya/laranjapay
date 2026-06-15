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
    // @node-rs/argon2 ships a native .node binary that rollup cannot parse.
    // Exclude it from bundling so nitro traces and copies it externally.
    // noExternals prevents a package from being externalized; we want it
    // externalized (the default), but we also need rollup to skip the binary.
    // The rollup-plugin-inject step tries to parse all resolved modules;
    // native addons must be excluded via rollupConfig.external.
    rollupConfig: {
      external: [/node-rs\/argon2/, /\.node$/],
    },
  },
});
