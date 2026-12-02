"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

let cachedUser: any = null;
let cachedAt = 0;
let inflightUserFetch: Promise<any> | null = null;
let cachedUnread = 0;
let cachedSubscribers: number | null = null;
let cachedStatsAt = 0;
const CACHE_TTL_MS = 60_000;
const STATS_TTL_MS = 20_000;

export function clearCachedPortalUser() {
  cachedUser = null;
  cachedAt = 0;
  inflightUserFetch = null;
  cachedUnread = 0;
  cachedSubscribers = null;
  cachedStatsAt = 0;
}

export function getCachedSidebarStats() {
  if (Date.now() - cachedStatsAt < STATS_TTL_MS) {
    return { unreadTotal: cachedUnread, subscriberTotal: cachedSubscribers };
  }
  return null;
}

export function setCachedSidebarStats(unreadTotal: number, subscriberTotal: number | null) {
  cachedUnread = unreadTotal;
  cachedSubscribers = subscriberTotal;
  cachedStatsAt = Date.now();
}

async function fetchPortalUserOnce() {
  if (!inflightUserFetch) {
    inflightUserFetch = fetch("/api/auth/me")
      .then((res) => {
        if (!res.ok) throw new Error("Unauthorized");
        return res.json();
      })
      .finally(() => {
        inflightUserFetch = null;
      });
  }
  return inflightUserFetch;
}

/**
 * Fast, isolated client session hook.
 * Returns cached user immediately across sidebar navigations and skips redundant
 * network calls while cache is fresh, deduplicating concurrent /api/auth/me calls.
 */
export function usePortalUser() {
  const router = useRouter();
  const [user, setUser] = useState<any>(() =>
    cachedUser && Date.now() - cachedAt < CACHE_TTL_MS ? cachedUser : null
  );
  const [authLoading, setAuthLoading] = useState<boolean>(!user);

  useEffect(() => {
    let active = true;
    const isFresh = cachedUser && Date.now() - cachedAt < CACHE_TTL_MS;
    if (isFresh) {
      setUser(cachedUser);
      setAuthLoading(false);
      return;
    }

    fetchPortalUserOnce()
      .then((data) => {
        if (!active) return;
        if (!data.user) {
          clearCachedPortalUser();
          router.push("/login");
        } else {
          cachedUser = data.user;
          cachedAt = Date.now();
          setUser(data.user);
          setAuthLoading(false);
        }
      })
      .catch(() => {
        if (!active) return;
        clearCachedPortalUser();
        router.push("/login");
      });

    return () => {
      active = false;
    };
  }, [router]);

  return { user, authLoading };
}
