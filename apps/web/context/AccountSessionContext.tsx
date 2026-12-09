"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import { profileFromVerifiedSupabaseUser, type VerifiedAccountProfileIdentity } from "@/lib/auth/verifiedSupabaseProfile";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { supabaseAccountBrowser } from "@/lib/auth/supabaseAccountBrowser";

type AccountProvider = "clerk" | "supabase";
type AccountDisplayUser = VerifiedAccountProfileIdentity & { id: string; fallbackImageUrl?: string | null };

type AccountSession = {
  isLoaded: boolean;
  userId: string | null;
  isSignedIn: boolean;
  provider: AccountProvider;
  user: AccountDisplayUser | null;
  signOut: () => Promise<void>;
};

const AccountSessionContext = createContext<AccountSession | null>(null);

/**
 * Website-only migration session. The server selects the provider, not a
 * browser-controlled query/header. In Supabase mode userId is the Supabase
 * auth user ID for client cache partitioning ONLY. API authorization still
 * resolves the verified legacy owner independently on the server.
 */
export function AccountSessionProvider({
  provider,
  children,
  initialUser = null,
}: {
  provider: AccountProvider;
  children: ReactNode;
  initialUser?: AccountDisplayUser | null;
}) {
  return provider === "supabase"
    ? <SupabaseAccountSessionProvider initialUser={initialUser}>{children}</SupabaseAccountSessionProvider>
    : <ClerkAccountSessionProvider>{children}</ClerkAccountSessionProvider>;
}

// Presentation only: load the saved avatar for the current authenticated account.
function useAccountDisplayAvatar(user: AccountDisplayUser | null) {
  const userId = user?.id;
  const [avatar, setAvatar] = useState<{ id: string; saved: string | null; fallback: string | null } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let controller: AbortController | undefined;

    function refresh() {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      void fetch("/api/account/profile", { cache: "no-store", signal: request.signal })
        .then(response => response.ok ? response.json() : null)
        .then(payload => {
          if (request.signal.aborted || !payload?.profile) return;
          const saved = payload.profile.avatar_url;
          const fallback = payload.identity?.image_url;
          setAvatar({
            id: userId!,
            saved: typeof saved === "string" ? saved.trim() || null : null,
            fallback: typeof fallback === "string" ? fallback.trim() || null : null,
          });
        })
        .catch(() => {});
    }

    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("filmwave-profile-image-change", refresh);
    return () => {
      controller?.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("filmwave-profile-image-change", refresh);
    };
  }, [userId]);

  if (!user) return null;
  if (avatar?.id !== user.id) return user;
  return { ...user, imageUrl: avatar.saved || avatar.fallback, fallbackImageUrl: avatar.fallback };
}

function ClerkAccountSessionProvider({ children }: { children: ReactNode }) {
  const { user: clerkUser, isLoaded: clerkLoaded } = useUser();
  const { signOut: clerkSignOut } = useClerk();
  const user = useMemo<AccountDisplayUser | null>(() => {
    if (!clerkUser) return null;
    return {
      id: clerkUser.id,
      firstName: clerkUser.firstName,
      lastName: clerkUser.lastName,
      fullName: clerkUser.fullName,
      username: clerkUser.username,
      imageUrl: clerkUser.imageUrl,
      primaryEmailAddress: {
        emailAddress: clerkUser.primaryEmailAddress?.emailAddress ?? null,
      },
    };
  }, [clerkUser]);
  const displayUser = useAccountDisplayAvatar(user);
  const signOut = useCallback(async () => {
    await clerkSignOut();
  }, [clerkSignOut]);
  const value = useMemo<AccountSession>(() => {
    const userId = user?.id ?? null;
    return { provider: "clerk", isLoaded: clerkLoaded, userId, isSignedIn: clerkLoaded && Boolean(userId), user: displayUser, signOut };
  }, [clerkLoaded, user, displayUser, signOut]);

  return <AccountSessionContext.Provider value={value}>{children}</AccountSessionContext.Provider>;
}

function SupabaseAccountSessionProvider({
  children,
  initialUser,
}: {
  children: ReactNode;
  initialUser: AccountDisplayUser | null;
}) {
  const [supabaseUser, setSupabaseUser] = useState<AccountDisplayUser | null>(initialUser);
  const [supabaseLoaded, setSupabaseLoaded] = useState(Boolean(initialUser));

  useEffect(() => {
    let active = true;
    let sessionVersion = 0;

    void supabaseAccountBrowser.auth.getUser().then(({ data, error }) => {
      // A late initial lookup must never restore a signed-out or replaced user.
      if (!active || sessionVersion !== 0) return;
      setSupabaseUser((current) => {
        if (error || !data.user) return null;
        const profile = profileFromVerifiedSupabaseUser(data.user);
        return {
          id: data.user.id,
          ...profile,
          fallbackImageUrl: profile.imageUrl,
          imageUrl: current?.id === data.user.id
            ? current.imageUrl || profile.imageUrl
            : profile.imageUrl,
        };
      });
      setSupabaseLoaded(true);
    }).catch(() => {
      if (!active || sessionVersion !== 0) return;
      setSupabaseUser(null);
      setSupabaseLoaded(true);
    });

    const { data: subscription } = supabaseAccountBrowser.auth.onAuthStateChange(
      (event, session) => {
        // Initial display identity comes from the independently verified lookup.
        if (!active || event === "INITIAL_SESSION") return;
        sessionVersion += 1;
        setSupabaseUser((current) => {
          if (!session?.user) return null;
          const profile = profileFromVerifiedSupabaseUser(session.user);
          return {
            id: session.user.id,
            ...profile,
            fallbackImageUrl: profile.imageUrl,
            imageUrl: current?.id === session.user.id
              ? current.imageUrl || profile.imageUrl
              : profile.imageUrl,
          };
        });
        setSupabaseLoaded(true);
      },
    );

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const displayUser = useAccountDisplayAvatar(supabaseUser);

  const signOut = useCallback(async () => {
    const { error } = await supabaseAccountBrowser.auth.signOut();
    if (error) throw error;
  }, []);
  const value = useMemo<AccountSession>(() => {
    const userId = supabaseUser?.id ?? null;
    return { provider: "supabase", isLoaded: supabaseLoaded, userId, isSignedIn: supabaseLoaded && Boolean(userId), user: displayUser, signOut };
  }, [supabaseLoaded, supabaseUser, displayUser, signOut]);

  return <AccountSessionContext.Provider value={value}>{children}</AccountSessionContext.Provider>;
}

export function useAccountSession() {
  const session = useContext(AccountSessionContext);
  if (!session) throw new Error("useAccountSession must be used inside AccountSessionProvider");
  return session;
}
