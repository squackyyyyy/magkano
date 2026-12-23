import { Bone, SkeletonPage, SkeletonTopbar } from "@/components/Skeleton";

export default function SettingsLoading() {
  return (
    <SkeletonPage label="Loading settings">
      <SkeletonTopbar back titleW={100} actions={0} />
      <section className="settings-group">
        <Bone w={90} h={14} style={{ marginBottom: "var(--space-200)" }} />
        <div className="card">
          <Bone h={44} shape="pill" />
        </div>
      </section>
      <section className="settings-group">
        <Bone w={70} h={14} style={{ marginBottom: "var(--space-200)" }} />
        <div className="card" style={{ display: "grid", gap: "var(--space-300)" }}>
          <Bone w="70%" h={18} />
          <Bone h={44} shape="pill" />
        </div>
      </section>
      <section className="settings-group">
        <Bone w={70} h={14} style={{ marginBottom: "var(--space-200)" }} />
        <div className="card" style={{ display: "grid", gap: "var(--space-300)" }}>
          <Bone w="70%" h={18} />
          <Bone h={44} shape="pill" />
        </div>
      </section>
    </SkeletonPage>
  );
}
