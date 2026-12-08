"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import BackendProfileMenu from "@/components/backend/BackendProfileMenu";

import { BackendSelect } from "@/components/backend/BackendControls";
import BackendPageHeader from "@/components/backend/BackendPageHeader";
import {
  BackendSidebarGroup,
  BackendSidebarHeading,
  BackendSidebarNavItem,
  BackendSidebarScrollArea,
  BackendSidebarShell,
} from "@/components/backend/BackendSidebar";
import BackendSidebarGlyph, {
  type BackendSidebarGlyphName,
} from "@/components/backend/BackendSidebarGlyph";
import ArtistAgreements from "@/components/artists/ArtistAgreements";
import ArtistAnalytics from "@/components/artists/ArtistAnalytics";
import ArtistEarnings from "@/components/artists/ArtistEarnings";
import ArtistMusicUploader from "@/components/artists/ArtistMusicUploader";
import ArtistNotifications from "@/components/artists/ArtistNotifications";
import ArtistOverview from "@/components/artists/ArtistOverview";
import ArtistPagePreview from "@/components/artists/ArtistPagePreview";
import ArtistPlaylistManager from "@/components/artists/ArtistPlaylistManager";
import ArtistProfileEditor from "@/components/artists/ArtistProfileEditor";
import ArtistReleaseManager from "@/components/artists/ArtistReleaseManager";
import ArtistTeamManager from "@/components/artists/ArtistTeamManager";
import Footer from "@/components/Footer";
import { usePlayer } from "@/context/PlayerContext";
import type { ArtistDashboardProfile } from "@/lib/artistDashboard";

type ArtistDashboardSection =
  | "overview"
  | "my-page"
  | "profile"
  | "music"
  | "releases"
  | "playlists"
  | "notifications"
  | "agreements"
  | "analytics"
  | "earnings"
  | "team";

type ArtistDashboardShellProps = {
  profiles: ArtistDashboardProfile[];
};

type ArtistNavGroup = {
  title: string;
  items: { section: ArtistDashboardSection; label: string }[];
};

const ARTIST_DASHBOARD_SECTION_STORAGE_KEY =
  "audioflume:artist-dashboard-section";

const NAV_ITEMS: { section: ArtistDashboardSection; label: string }[] = [
  { section: "overview", label: "Overview" },
  { section: "my-page", label: "My Page" },
  { section: "profile", label: "Profile" },
  { section: "music", label: "Music" },
  { section: "releases", label: "Releases" },
  { section: "playlists", label: "Playlists" },
  { section: "notifications", label: "Notifications" },
  { section: "agreements", label: "Agreements" },
  { section: "analytics", label: "Analytics" },
  { section: "earnings", label: "Earnings" },
  { section: "team", label: "Team" },
];

const ARTIST_NAV_ICONS: Record<
  ArtistDashboardSection,
  BackendSidebarGlyphName
> = {
  overview: "dashboard",
  "my-page": "page",
  profile: "profile",
  music: "music",
  releases: "release",
  playlists: "playlist",
  notifications: "notifications",
  agreements: "agreements",
  analytics: "analytics",
  earnings: "earnings",
  team: "team",
};

const NAV_GROUPS: ArtistNavGroup[] = [
  {
    title: "Manage",
    items: [
      { section: "music", label: "Music" },
      { section: "releases", label: "Releases" },
      { section: "playlists", label: "Playlists" },
    ],
  },
  {
    title: "Workspace",
    items: [
      { section: "notifications", label: "Notifications" },
      { section: "agreements", label: "Agreements" },
      { section: "analytics", label: "Analytics" },
      { section: "earnings", label: "Earnings" },
      { section: "team", label: "Team" },
    ],
  },
];

function isArtistDashboardSection(
  value: string | null,
): value is ArtistDashboardSection {
  return NAV_ITEMS.some((item) => item.section === value);
}

function canViewEarnings(role: ArtistDashboardProfile["role"]) {
  return role === "owner" || role === "manager";
}

function getArtistDashboardHref(
  section: ArtistDashboardSection,
  artistId: string,
) {
  const params = new URLSearchParams({ section });
  if (artistId) params.set("artist", artistId);
  return `/artists/dashboard?${params.toString()}`;
}

function formatStatus(status: ArtistDashboardProfile["status"]) {
  if (status === "approved") return "Approved";
  if (status === "rejected") return "Changes needed";
  if (status === "suspended") return "Suspended";
  return "Pending review";
}

function formatRole(role: ArtistDashboardProfile["role"]) {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

function Overview({ artist }: { artist: ArtistDashboardProfile }) {
  return <ArtistOverview artist={artist} />;
}

function PlaceholderSection({ section }: { section: ArtistDashboardSection }) {
  const label = NAV_ITEMS.find((item) => item.section === section)?.label ?? "Artist";

  return (
    <div className="filmwave-backend-section flex min-h-[280px] items-center justify-center px-6 text-center">
      <div className="font-[family-name:var(--font-aktiv-grotesk)] text-base font-medium tracking-[-0.03em] text-[var(--text-primary)]">
        {label}
      </div>
    </div>
  );
}

export default function ArtistDashboardShell({ profiles }: ArtistDashboardShellProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentSong } = usePlayer();
  const playerVisible = Boolean(currentSong);
  const requestedSection = searchParams.get("section");
  const requestedArtistId = searchParams.get("artist");
  const [dashboardProfiles, setDashboardProfiles] = useState(profiles);
  const [activeArtistId, setActiveArtistId] = useState(profiles[0]?.id ?? "");
  const [activeSection, setActiveSection] =
    useState<ArtistDashboardSection>("overview");
  const [sectionReady, setSectionReady] = useState(false);
  const [sectionViewVersion, setSectionViewVersion] = useState(0);
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);

  useEffect(() => {
    if (
      requestedArtistId &&
      profiles.some((profile) => profile.id === requestedArtistId)
    ) {
      setActiveArtistId(requestedArtistId);
    }

    const storedSection = window.localStorage.getItem(
      ARTIST_DASHBOARD_SECTION_STORAGE_KEY,
    );
    const nextSection = isArtistDashboardSection(requestedSection)
      ? requestedSection
      : isArtistDashboardSection(storedSection)
        ? storedSection
        : "overview";

    setActiveSection(nextSection);
    window.localStorage.setItem(
      ARTIST_DASHBOARD_SECTION_STORAGE_KEY,
      nextSection,
    );
    setSectionReady(true);
  }, [profiles, requestedArtistId, requestedSection]);

  const activeArtist = useMemo(
    () =>
      dashboardProfiles.find((profile) => profile.id === activeArtistId) ??
      dashboardProfiles[0],
    [activeArtistId, dashboardProfiles],
  );

  useEffect(() => {
    if (!sectionReady || !activeArtist?.id) {
      setNotificationUnreadCount(0);
      return;
    }

    let cancelled = false;

    async function loadNotificationCount() {
      try {
        const response = await fetch(
          `/api/artists/${activeArtist.id}/notifications`,
          { cache: "no-store" },
        );
        const payload = (await response.json().catch(() => null)) as
          | { unread_count?: number }
          | null;

        if (!response.ok || cancelled) return;

        setNotificationUnreadCount(
          typeof payload?.unread_count === "number" ? payload.unread_count : 0,
        );
      } catch {
        if (!cancelled) setNotificationUnreadCount(0);
      }
    }

    void loadNotificationCount();

    return () => {
      cancelled = true;
    };
  }, [activeArtist?.id, activeSection, sectionReady]);

  const activeSectionLabel =
    NAV_ITEMS.find((item) => item.section === activeSection)?.label ?? "Artist";

  function handleSectionChange(section: ArtistDashboardSection) {
    setSectionViewVersion((current) => current + 1);
    setActiveSection(section);
    window.localStorage.setItem(ARTIST_DASHBOARD_SECTION_STORAGE_KEY, section);
  }

  function handleArtistChange(artistId: string) {
    setActiveArtistId(artistId);
    router.replace(getArtistDashboardHref(activeSection, artistId), {
      scroll: false,
    });
  }

  function handleProfileSaved(
    updatedArtist: Partial<ArtistDashboardProfile> & { id: string },
  ) {
    setDashboardProfiles((current) =>
      current.map((profile) =>
        profile.id === updatedArtist.id
          ? { ...profile, ...updatedArtist }
          : profile,
      ),
    );
  }

  function handleSongUploaded() {
    // New uploads are not approved yet, so the approved-track stat does not change here.
  }

  function handleReleaseCreated() {
    if (!activeArtist) return;

    setDashboardProfiles((current) =>
      current.map((profile) =>
        profile.id === activeArtist.id
          ? {
              ...profile,
              stats: {
                ...profile.stats,
                releases: profile.stats.releases + 1,
              },
            }
          : profile,
      ),
    );
  }

  function handlePlaylistCreated() {
    if (!activeArtist) return;

    setDashboardProfiles((current) =>
      current.map((profile) =>
        profile.id === activeArtist.id
          ? {
              ...profile,
              stats: {
                ...profile.stats,
                playlists: profile.stats.playlists + 1,
              },
            }
          : profile,
      ),
    );
  }

  if (!activeArtist) {
    return (
      <main className="min-h-screen bg-[var(--bg-primary)] px-5 pt-[112px] text-[var(--text-primary)] md:px-10">
        <div className="mx-auto max-w-[900px]">
          <div className="filmwave-backend-section px-6 py-10 text-center">
            <h1 className="font-[family-name:var(--font-aktiv-grotesk)] text-2xl font-medium tracking-[-0.04em]">
              No artist profile yet
            </h1>
            <p className="mx-auto mt-2 max-w-[460px] text-sm leading-6 text-[var(--text-secondary)]">
              Create an artist application first. Once the profile exists, this dashboard becomes its central workspace.
            </p>
            <Link
              href="/artists/apply"
              className="filmwave-backend-button filmwave-backend-button-primary mt-5"
            >
              Apply as an artist
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const isMyPage = activeSection === "my-page";
  const earningsVisible = canViewEarnings(activeArtist.role);

  return (
    <main
      className={`backend-workspace-page min-h-screen text-[var(--text-primary)] pt-0 ${sectionReady ? "" : "invisible"}`}
    >
      <BackendSidebarShell workspace bottom={playerVisible ? "var(--filmwave-player-height, 72px)" : "0px"} footer={<BackendProfileMenu profiles={dashboardProfiles} activeArtistId={activeArtist.id} onArtistChange={handleArtistChange} activeArtistDetail={`${formatStatus(activeArtist.status)} · ${formatRole(activeArtist.role)}`} />}>
        <BackendSidebarScrollArea>
          <div>
            <BackendSidebarHeading>Artist</BackendSidebarHeading>
            <div className="flex flex-col gap-px">
              <BackendSidebarNavItem
                href={getArtistDashboardHref("overview", activeArtist.id)}
                active={sectionReady && activeSection === "overview"}
                leading={<BackendSidebarGlyph name={ARTIST_NAV_ICONS.overview} />}
                onClick={() => handleSectionChange("overview")}
              >
                Overview
              </BackendSidebarNavItem>
              <BackendSidebarNavItem
                href={getArtistDashboardHref("profile", activeArtist.id)}
                active={sectionReady && activeSection === "profile"}
                leading={<BackendSidebarGlyph name={ARTIST_NAV_ICONS.profile} />}
                onClick={() => handleSectionChange("profile")}
              >
                Profile
              </BackendSidebarNavItem>
              <BackendSidebarNavItem
                href={getArtistDashboardHref("my-page", activeArtist.id)}
                active={sectionReady && activeSection === "my-page"}
                leading={<BackendSidebarGlyph name={ARTIST_NAV_ICONS["my-page"]} />}
                onClick={() => handleSectionChange("my-page")}
              >
                My Page
              </BackendSidebarNavItem>
            </div>
          </div>

          <div className="mt-8 grid gap-8">
            {NAV_GROUPS.map((group) => (
              <BackendSidebarGroup key={group.title} title={group.title}>
                {group.items
                  .filter(
                    (item) => item.section !== "earnings" || earningsVisible,
                  )
                  .map((item) => (
                    <BackendSidebarNavItem
                      key={item.section}
                      href={getArtistDashboardHref(item.section, activeArtist.id)}
                      active={sectionReady && activeSection === item.section}
                      leading={<BackendSidebarGlyph name={ARTIST_NAV_ICONS[item.section]} />}
                      trailing={item.section === "notifications" && notificationUnreadCount > 0 ? <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--danger)] px-1.5 text-[10px] font-medium leading-none text-[var(--danger-contrast)]" aria-label={`${notificationUnreadCount} unread ${notificationUnreadCount === 1 ? "notification" : "notifications"}`}>{notificationUnreadCount > 99 ? "99+" : notificationUnreadCount}</span> : null}
                      onClick={() => handleSectionChange(item.section)}
                    >
                      {item.label}
                    </BackendSidebarNavItem>
                  ))}
              </BackendSidebarGroup>
            ))}
          </div>
        </BackendSidebarScrollArea>
      </BackendSidebarShell>

      <section
        className={
          isMyPage
            ? "min-h-screen bg-[var(--bg-primary)] p-0"
            : "min-h-screen bg-[var(--backend-workspace-canvas)] px-5 pb-0 md:px-10"
        }
        style={
          isMyPage
            ? undefined
            : { paddingTop: "24px" }
        }
      >
        <div
          className={
            isMyPage
              ? "w-full"
              : "mx-auto max-w-[var(--filmwave-backend-content-max-width)]"
          }
        >
          <div className={`mb-5 md:hidden ${isMyPage ? "px-5 pt-5" : ""}`}>
            {dashboardProfiles.length > 1 ? (
              <BackendSelect
                value={activeArtist.id}
                onChange={(event) => handleArtistChange(event.target.value)}
                className="mb-3"
              >
                {dashboardProfiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.name}
                  </option>
                ))}
              </BackendSelect>
            ) : null}

            <nav
              className="flex overflow-x-auto border-[1.25px] border-[var(--border)] bg-[var(--bg-primary)]"
              aria-label="Artist dashboard sections"
            >
              {NAV_ITEMS.filter(
                (item) => item.section !== "earnings" || earningsVisible,
              ).map((item) => (
                <Link
                  key={item.section}
                  href={getArtistDashboardHref(item.section, activeArtist.id)}
                  onClick={() => handleSectionChange(item.section)}
                  className={`flex h-[38px] shrink-0 items-center px-3 text-xs transition-colors ${
                    sectionReady && activeSection === item.section
                      ? "bg-[var(--bg-hover)] text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  {item.label}
                  {item.section === "notifications" && notificationUnreadCount > 0 && <span className="ml-2"><span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--danger)] px-1.5 text-[10px] font-medium leading-none text-[var(--danger-contrast)]" aria-label={`${notificationUnreadCount} unread ${notificationUnreadCount === 1 ? "notification" : "notifications"}`}>{notificationUnreadCount > 99 ? "99+" : notificationUnreadCount}</span></span>}
                </Link>
              ))}
            </nav>
          </div>

          {!isMyPage ? (
            <BackendPageHeader section="Artist" label={activeSectionLabel} compact />
          ) : null}

          {activeSection === "overview" ? (
            <Overview
              key={`${activeArtist.id}-overview-${sectionViewVersion}`}
              artist={activeArtist}
            />
          ) : activeSection === "my-page" ? (
            <ArtistPagePreview
              key={`${activeArtist.id}-my-page-${sectionViewVersion}`}
              artist={activeArtist}
              onSaved={handleProfileSaved}
            />
          ) : activeSection === "profile" ? (
            <ArtistProfileEditor
              key={`${activeArtist.id}-profile-${sectionViewVersion}`}
              artist={activeArtist}
              onSaved={handleProfileSaved}
            />
          ) : activeSection === "music" ? (
            <ArtistMusicUploader
              key={`${activeArtist.id}-music-${sectionViewVersion}`}
              artist={activeArtist}
              onUploaded={handleSongUploaded}
              onNotificationCreated={() =>
                setNotificationUnreadCount((current) => current + 1)
              }
            />
          ) : activeSection === "releases" ? (
            <ArtistReleaseManager
              key={`${activeArtist.id}-releases-${sectionViewVersion}`}
              artist={activeArtist}
              onReleaseCreated={handleReleaseCreated}
            />
          ) : activeSection === "playlists" ? (
            <ArtistPlaylistManager
              key={`${activeArtist.id}-playlists-${sectionViewVersion}`}
              artist={activeArtist}
              onPlaylistCreated={handlePlaylistCreated}
            />
          ) : activeSection === "notifications" ? (
            <ArtistNotifications
              key={`${activeArtist.id}-notifications-${sectionViewVersion}`}
              artistId={activeArtist.id}
              onUnreadCountChange={setNotificationUnreadCount}
            />
          ) : activeSection === "agreements" ? (
            <ArtistAgreements
              key={`${activeArtist.id}-agreements-${sectionViewVersion}`}
              artistId={activeArtist.id}
            />
          ) : activeSection === "analytics" ? (
            <ArtistAnalytics
              key={`${activeArtist.id}-analytics-${sectionViewVersion}`}
              artistId={activeArtist.id}
            />
          ) : activeSection === "earnings" && earningsVisible ? (
            <ArtistEarnings
              key={`${activeArtist.id}-earnings-${sectionViewVersion}`}
              artistId={activeArtist.id}
            />
          ) : activeSection === "team" ? (
            <ArtistTeamManager
              key={`${activeArtist.id}-team-${sectionViewVersion}`}
              artist={activeArtist}
            />
          ) : (
            <PlaceholderSection
              key={`${activeArtist.id}-${activeSection}-${sectionViewVersion}`}
              section={activeSection}
            />
          )}

          {!isMyPage ? (
            <div className="mt-16">
              <Footer showTopBorder={false} pageGutter={false} />
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
