import { Suspense } from "react";
import { OfflineHome } from "@/components/OfflineHome";
import { HomeSkeletonPage } from "@/components/Skeleton";

/**
 * Home without a server: a static page with no data in it, which the service worker keeps on the
 * phone and shows at / when the real one can't load (public/sw.js).
 */
export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <Suspense fallback={<HomeSkeletonPage />}>
      <OfflineHome />
    </Suspense>
  );
}
