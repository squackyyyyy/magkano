"use client";

import { useEffect, useState } from "react";
import { SegmentedControl } from "./SegmentedControl";
import { applyTheme, type ThemePref } from "@/lib/theme";

export function ThemeToggle() {
  const [pref, setPref] = useState<ThemePref>("system");

  useEffect(() => {
    setPref((localStorage.getItem("theme") as ThemePref) || "system");
  }, []);

  return (
    <SegmentedControl<ThemePref>
      name="theme"
      label="Appearance"
      value={pref}
      onChange={(p) => {
        setPref(p);
        localStorage.setItem("theme", p);
        applyTheme();
      }}
      options={[
        { value: "light", label: "Light" },
        { value: "dark", label: "Dark" },
        { value: "system", label: "System" },
      ]}
    />
  );
}
