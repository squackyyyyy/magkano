"use client";

import { useEffect } from "react";
import { forgetSnapshot } from "@/lib/offline";

/** On the sign-in page: signing out also clears this device's offline copy. */
export function ForgetExpenses() {
  useEffect(forgetSnapshot, []);
  return null;
}
