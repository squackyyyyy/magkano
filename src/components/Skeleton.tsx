/** Placeholder shapes shown while a page's data loads. Screen readers hear one "Loading" status. */
type BoneProps = { w?: number | string; h?: number; shape?: "pill" | "circle"; style?: React.CSSProperties };

export function Bone({ w = "100%", h = 16, shape, style }: BoneProps) {
  return <span className={`skeleton${shape ? ` skeleton--${shape}` : ""}`} style={{ width: w, height: h, ...style }} />;
}

export function SkeletonPage({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="shell" role="status" aria-busy="true" aria-label={label}>
      <div aria-hidden>{children}</div>
    </div>
  );
}

/** Top bar with an optional back button, a title and a few round actions. */
export function SkeletonTopbar({ back = false, titleW = 120, actions = 2 }: { back?: boolean; titleW?: number; actions?: number }) {
  return (
    <header className="topbar">
      {back && <Bone w={24} h={24} shape="circle" style={{ margin: "0 10px 0 0" }} />}
      <span style={{ flex: 1 }}>
        <Bone w={titleW} h={24} />
      </span>
      {Array.from({ length: actions }, (_, i) => (
        <Bone key={i} w={28} h={28} shape="circle" style={{ margin: "0 8px" }} />
      ))}
    </header>
  );
}

/** One placeholder row: a category icon, two lines, and an amount. */
export function SkeletonRow({ titleW = "70%" }: { titleW?: string }) {
  return (
    <div className="skeleton-row">
      <Bone w={36} h={36} shape="circle" />
      <span className="skeleton-row__main">
        <Bone w={titleW} h={18} />
        <Bone w="40%" h={14} />
      </span>
      <Bone w={72} h={18} />
    </div>
  );
}

/** A day label and a card of rows. */
export function ListSkeleton() {
  return (
    <>
      <Bone w={120} h={14} style={{ margin: "0 0 var(--space-200) var(--space-100)" }} />
      <div className="card">
        {["70%", "58%", "46%"].map((w) => (
          <SkeletonRow key={w} titleW={w} />
        ))}
      </div>
    </>
  );
}

/** The whole Home screen while it loads. */
export function HomeSkeletonPage() {
  return (
    <SkeletonPage label="Loading your expenses">
      <SkeletonTopbar titleW={96} actions={2} />
      <section className="card balance">
        <div className="skeleton-stack" style={{ gap: "var(--space-300)" }}>
          <Bone w={140} h={24} />
          <Bone w={190} h={44} />
          <Bone w={110} h={18} />
        </div>
      </section>
      <div style={{ marginTop: "var(--space-500)" }}>
        <Bone h={48} shape="pill" />
      </div>
      <section style={{ marginTop: "var(--space-500)" }}>
        <ListSkeleton />
      </section>
    </SkeletonPage>
  );
}

/** Content placeholder while fresh data loads (the page's own top bar stays). */
export function RefreshSkeleton({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading">
      <div aria-hidden>{children}</div>
    </div>
  );
}
