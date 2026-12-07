"use client";

import { useAccountSession } from "@/context/AccountSessionContext";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";

type ArtistInvitesContextValue = {
  pendingInviteCount: number;
  refreshPendingInvites: () => Promise<void>;
};

const ArtistInvitesContext = createContext<ArtistInvitesContextValue | null>(null);

export function ArtistInvitesProvider({
  initialPendingCount,
  children,
}: {
  initialPendingCount: number;
  children: ReactNode;
}) {
  const { provider, userId, isLoaded: isAuthLoaded, isSignedIn } = useAccountSession();
  const [pendingInviteCount, setPendingInviteCount] = useState(initialPendingCount);
  const accountKey = isAuthLoaded ? `${provider}:${userId ?? "signed-out"}` : null;
  const previousAccountKey = useRef(accountKey);
  const activeRequest = useRef<AbortController | null>(null);

  useLayoutEffect(() => {
    if (!accountKey) return;
    if (!isSignedIn || (previousAccountKey.current && previousAccountKey.current !== accountKey)) {
      setPendingInviteCount(0);
    }
    previousAccountKey.current = accountKey;
    return () => {
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [accountKey, isSignedIn]);

  const refreshPendingInvites = useCallback(async () => {
    // The claim endpoint verifies the account using the server-selected provider.
    // Never supply a browser-controlled identity or reuse a stale request.
    if (!isAuthLoaded) return;
    activeRequest.current?.abort();
    activeRequest.current = null;

    if (!isSignedIn) {
      setPendingInviteCount(0);
      return;
    }

    const controller = new AbortController();
    activeRequest.current = controller;
    try {
      const response = await fetch("/api/artists/claim", { cache: "no-store", signal: controller.signal });
      const body = (await response.json().catch(() => ({}))) as {
        invitations?: unknown[];
      };

      if (controller.signal.aborted || activeRequest.current !== controller) return;
      if (response.ok) {
        setPendingInviteCount(
          Array.isArray(body.invitations) ? body.invitations.length : 0,
        );
      } else if (response.status === 401) {
        setPendingInviteCount(0);
      }
    } catch {
      // Keep the last known count if a background refresh fails.
    } finally {
      if (activeRequest.current === controller) activeRequest.current = null;
    }
  }, [isAuthLoaded, isSignedIn, accountKey]);

  useEffect(() => {
    void refreshPendingInvites();
  }, [refreshPendingInvites]);

  useEffect(() => {
    window.addEventListener("focus", refreshPendingInvites);

    return () => {
      window.removeEventListener("focus", refreshPendingInvites);
    };
  }, [refreshPendingInvites]);

  const value = useMemo(
    () => ({ pendingInviteCount, refreshPendingInvites }),
    [pendingInviteCount, refreshPendingInvites],
  );

  return (
    <ArtistInvitesContext.Provider value={value}>
      {children}
    </ArtistInvitesContext.Provider>
  );
}

export function useArtistInvites() {
  const context = useContext(ArtistInvitesContext);

  if (!context) {
    throw new Error("useArtistInvites must be used within ArtistInvitesProvider");
  }

  return context;
}
