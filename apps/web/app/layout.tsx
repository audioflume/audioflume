import { ClerkProvider } from "@clerk/nextjs";
import { currentUser } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { Roboto_Mono } from "next/font/google";
import { Suspense, type CSSProperties } from "react";
import LastFrontendPage from "@/components/LastFrontendPage";
import { cookies } from "next/headers";
import { PlayerProvider } from "@/context/PlayerContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { UserPreferencesProvider } from "@/context/UserPreferencesContext";
import { PlaylistsProvider } from "@/context/PlaylistsContext";
import { ProjectsProvider } from "@/context/ProjectsContext";
import { FavoritesProvider } from "@/context/FavoritesContext";
import { ArtistInvitesProvider } from "@/context/ArtistInvitesContext";
import { AccountSessionProvider } from "@/context/AccountSessionContext";
import { resolveAccountOwner } from "@/lib/auth/resolveAccountOwner";
import { supabaseServer } from "@/lib/supabaseServer";
import { verifiedSupabaseClaimEmails } from "@/lib/auth/verifiedSupabaseClaimEmails";
import { selectAccountAuthProvider } from "@/lib/auth/selectAccountAuthProvider";
import PlayerRenderer from "@/components/PlayerRenderer";
import SimilarSongsOverlay from "@/components/SimilarSongsOverlay";
import SidebarRenderer from "@/components/SidebarRenderer";
import Header from "@/components/Header";
import WebsiteAuthModal from "@/components/auth/WebsiteAuthModal";
import ArtistInviteBanner from "@/components/ArtistInviteBanner";
import IconButtonTitleSync from "@/components/IconButtonTitleSync";
import MusicFilterToolbarBehavior from "@/components/MusicFilterToolbarBehavior";
import SideFilterPanelBehavior from "@/components/SideFilterPanelBehavior";
import { getPendingArtistInviteCount } from "@/lib/pendingArtistInvites";
import "./globals.css";
import "./public-action-buttons.css";
import "./interaction-defaults.css";
import "./music-library-web-refinements.css";
import "./discover/discover-page.css";
import "../components/backend/BackendUI.css";
import "../components/admin/AdminPageLayout.css";
import "../../../packages/shared/styles/music-sort-button-width.css";
import "../../../packages/shared/styles/playlist-library.css";
import "../../../packages/shared/styles/shell-chrome.css";
import "../../../packages/shared/styles/header-search-bar.css";
import "../../../packages/shared/styles/header-search-toolbar.css";
import "../../../packages/shared/styles/music-side-filter.css";
import "./music-library-web-layout.css";
import "../../../packages/shared/styles/header-search-shell.css";
import "./music-filter-rail-order.css";
import "../../../packages/shared/styles/music-shared-controls.css";
import "./music-library-search-theme.css";
import "./song-player-typography.css";
import "./typography-normalization.css";

const robotoMono = Roboto_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-roboto-mono-filmwave",
});

const TYPEKIT_STYLESHEET = "https://use.typekit.net/tjk0kys.css";
const R2_CDN_ORIGIN = "https://pub-56e6a9dcaf364dd4bcde4a5fe65a5b9a.r2.dev";
export const metadata: Metadata = {
  title: "Audioflume",
  description: "Royalty-free music for filmmakers",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const accountProvider = selectAccountAuthProvider(process.env.AUDIOFLUME_ACCOUNT_AUTH_PROVIDER);
  let user: Awaited<ReturnType<typeof currentUser>> = null;
  let initialSupabaseAccountUser = null;

  if (accountProvider === "supabase") {
    const owner = await resolveAccountOwner();

    if (owner.status === 200 && owner.supabaseUserId && owner.profileIdentity) {
      const { data, error } = await supabaseServer
        .from("user_profiles")
        .select("avatar_url")
        .eq("clerk_user_id", owner.userId)
        .maybeSingle();

      if (error) {
        console.error("Failed to preload account avatar:", error);
      }

      initialSupabaseAccountUser = {
        id: owner.supabaseUserId,
        ...owner.profileIdentity,
        fallbackImageUrl: owner.profileIdentity.imageUrl,
        imageUrl:
          (typeof data?.avatar_url === "string" && data.avatar_url.trim())
            ? data.avatar_url
            : owner.profileIdentity.imageUrl,
      };
    }
  }


  // Artist invitation preloading is still Clerk-only. Never use an unrelated
  // simultaneous Clerk session to preload invitations for a Supabase account.
  if (accountProvider === "clerk") {
    try {
      user = await currentUser();
    } catch (error) {
      console.error("Failed to preload Clerk user in root layout:", error);
    }
  }

  const themeCookie =
    cookieStore.get("filmwave-theme-mode")?.value ??
    cookieStore.get("filmwave-theme")?.value;
  const sidebarCollapsedCookie = cookieStore.get(
    "filmwave-sidebar-collapsed",
  )?.value;
  const initialTheme = themeCookie === "light" ? "light" : "dark";
  const initialSidebarCollapsed = sidebarCollapsedCookie === "true";
  let initialPendingArtistInviteCount = 0;

  if (user?.id) {
    try {
      initialPendingArtistInviteCount = await getPendingArtistInviteCount(user);
    } catch (error) {
      console.error("Failed to preload artist invitation count:", error);
    }
  } else if (accountProvider === "supabase" && initialSupabaseAccountUser?.id) {
    try {
      const { data, error } = await supabaseServer.auth.admin.getUserById(initialSupabaseAccountUser.id);
      if (error || data.user?.id !== initialSupabaseAccountUser.id) throw error ?? new Error("Invalid auth subject");
      const emails = verifiedSupabaseClaimEmails(initialSupabaseAccountUser.id, data.user);
      if (emails.length) {
        initialPendingArtistInviteCount = await getPendingArtistInviteCount({
          emailAddresses: emails.map((emailAddress) => ({
            emailAddress,
            verification: { status: "verified" },
          })),
        });
      }
    } catch (error) {
      console.error("Failed to preload Supabase artist invitations:", error);
    }
  }

  const hasPendingArtistInvites = initialPendingArtistInviteCount > 0;
  const initialInviteBadgeCount =
    initialPendingArtistInviteCount > 99
      ? "99+"
      : String(initialPendingArtistInviteCount);
  const htmlClassName = [
    robotoMono.variable,
    hasPendingArtistInvites ? "filmwave-artist-invite-banner-active" : "",
    hasPendingArtistInvites ? "filmwave-artist-invite-pending" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const htmlStyle = hasPendingArtistInvites
    ? ({
        "--filmwave-artist-invite-count": `"${initialInviteBadgeCount}"`,
      } as CSSProperties)
    : undefined;

  const content = (
      <html
        lang="en"
        className={htmlClassName}
        style={htmlStyle}
        data-theme={initialTheme}
        suppressHydrationWarning
      >
        <head>
          <script
            dangerouslySetInnerHTML={{
              __html: `
                (function () {
                  try {
                    var theme =
                      window.localStorage.getItem("filmwave-theme-mode") ||
                      window.localStorage.getItem("filmwave-theme");
                    if (theme !== "light" && theme !== "dark") {
                      theme =
                        document.documentElement.dataset.theme === "light"
                          ? "light"
                          : "dark";
                    }
                    document.documentElement.dataset.theme = theme;
                    document.documentElement.classList.toggle(
                      "light",
                      theme === "light",
                    );
                    document.cookie =
                      "filmwave-theme-mode=" +
                      theme +
                      ";path=/;max-age=31536000;SameSite=Lax";
                    document.cookie =
                      "filmwave-theme=" +
                      theme +
                      ";path=/;max-age=31536000;SameSite=Lax";
                  } catch (_) {}
                })();
              `,
            }}
          />
          <link rel="stylesheet" href={TYPEKIT_STYLESHEET} />
          <link rel="preconnect" href={R2_CDN_ORIGIN} />
          <link rel="dns-prefetch" href={R2_CDN_ORIGIN} />
        </head>
        <body>
          <AccountSessionProvider provider={accountProvider} initialUser={initialSupabaseAccountUser}>
          <ArtistInvitesProvider
            initialPendingCount={initialPendingArtistInviteCount}
          >
            <UserPreferencesProvider>
              <ThemeProvider>
                <PlaylistsProvider>
                  <ProjectsProvider>
                    <PlayerProvider>
                      <FavoritesProvider>
                        <ArtistInviteBanner />
                        <Header />
                        <Suspense fallback={null}><LastFrontendPage /></Suspense>
                        <WebsiteAuthModal provider={accountProvider} />
                        <SidebarRenderer initialCollapsed={initialSidebarCollapsed} />
                        {children}
                        <PlayerRenderer />
                        <SimilarSongsOverlay />
                        <IconButtonTitleSync />
                        <MusicFilterToolbarBehavior />
                        <SideFilterPanelBehavior />
                      </FavoritesProvider>
                    </PlayerProvider>
                  </ProjectsProvider>
                </PlaylistsProvider>
              </ThemeProvider>
            </UserPreferencesProvider>
          </ArtistInvitesProvider>
          </AccountSessionProvider>
        </body>
      </html>
  );

  return accountProvider === "clerk" ? <ClerkProvider>{content}</ClerkProvider> : content;
}