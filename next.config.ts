import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev/test-only in-process Postgres (DATABASE_URL=pglite:…): load it from node_modules, don't bundle its WASM.
  serverExternalPackages: ["@electric-sql/pglite"],
  // …and never ship it in deployed functions (~17 MB); production refuses pglite: anyway (src/db/client.ts).
  outputFileTracingExcludes: { "*": ["node_modules/@electric-sql/pglite/**"] },
  // Private app: tell search engines not to index or follow anything, including non-HTML files.
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] }];
  },
};

export default nextConfig;
