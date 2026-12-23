"use client";

import { useLayoutEffect } from "react";
import { setAccount } from "@/lib/offline";

/** On every page that reads or sends the phone's expenses: whose they are, before the first paint and the first sync. */
export function SetAccount({ id, isOwner }: { id: string; isOwner: boolean }) {
  useLayoutEffect(() => setAccount(id, isOwner), [id, isOwner]);
  return null;
}
