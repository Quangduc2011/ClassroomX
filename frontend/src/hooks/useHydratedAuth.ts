"use client";

import { useEffect, useState } from "react";
import { useAuthStore } from "@/store/auth";

export function useHydratedAuth(): boolean {
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const p = useAuthStore.persist;
    if (!p) {
      setHydrated(true);
      return;
    }
    const unsub = p.onFinishHydration(() => setHydrated(true));
    if (!p.hasHydrated()) {
      void p.rehydrate();
    } else {
      setHydrated(true);
    }
    return unsub;
  }, []);

  return hydrated;
}
