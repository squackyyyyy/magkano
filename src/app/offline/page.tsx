import { Suspense } from "react";
import { OfflineHome } from "@/components/OfflineHome";
import { HomeSkeletonPage } from "@/components/Skeleton";
import { OPENING_SCRIPT } from "@/lib/opening";

/**
 * Home without a server: a static page with no data in it, which the service worker keeps on the
 * phone and shows at / in two cases (public/sw.js): as the loading skeleton while the app opens,
 * and with the phone's own copy when the real one can't load.
 */
export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <>
      <Suspense fallback={<HomeSkeletonPage />}>
        <OfflineHome />
      </Suspense>
      <script dangerouslySetInnerHTML={{ __html: OPENING_SCRIPT }} />
    </>
  );
}
