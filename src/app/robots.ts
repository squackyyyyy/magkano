import type { MetadataRoute } from "next";

/** Private app: every crawler stays out. Pages also carry noindex. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
