"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAccountSession } from "@/context/AccountSessionContext";
import AccountAvatar, { accountInitials } from "@/components/AccountAvatar";
import { useTheme } from "@/context/ThemeContext";
import BackendSidebarGlyph from "./BackendSidebarGlyph";
import CheckIcon from "@/components/icons/CheckIcon";
import { getLastFrontendPage } from "@/components/LastFrontendPage";

type Profile = { id: string; name: string; profile_image_url?: string | null };
type Props = {
  profiles?: Profile[];
  activeArtistId?: string;
  activeArtistDetail?: string;
  onArtistChange?: (id: string) => void;
};

function Avatar({ name, image }: { name: string; image?: string | null }) {
  return <span className="backend-profile-avatar">{image ? <img src={image} alt="" /> : name.slice(0, 1).toUpperCase()}</span>;
}

export default function BackendProfileMenu({ profiles, activeArtistId, activeArtistDetail, onArtistChange }: Props) {
  const { user, userId, signOut } = useAccountSession();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [returnHref, setReturnHref] = useState("/discover");
  useEffect(() => { setReturnHref(getLastFrontendPage()); }, [open]);
  const [available, setAvailable] = useState<Profile[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const name = user?.firstName || user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress || "Audioflume account";

  useEffect(() => {
    if (!userId || profiles) return;
    const controller = new AbortController();
    if (!profiles) {
      Promise.all([
        fetch("/api/artists/access", { signal: controller.signal, cache: "no-store" }).then(r => r.ok ? r.json() : null),
        fetch("/api/artists/directory", { signal: controller.signal, cache: "no-store" }).then(r => r.ok ? r.json() : null),
      ]).then(([access, directory]) => {
        if (controller.signal.aborted) return;
        const ids = new Set<string>((access?.memberships ?? []).map((m: { artist_id: string }) => m.artist_id));
        setAvailable(Array.isArray(directory?.artists) ? directory.artists.filter((artist: Profile) => ids.has(artist.id)) : []);
      }).catch(() => {});
    }
    return () => controller.abort();
  }, [userId, profiles]);

  useEffect(() => { setAvailable([]); setOpen(false); }, [userId]);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) { if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false); }
    function escape(event: KeyboardEvent) { if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); } }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  const artists = profiles ?? available;
  useEffect(() => {
    for (const artist of artists) {
      if (artist.profile_image_url) {
        const image = new Image();
        image.src = artist.profile_image_url;
      }
    }
  }, [artists]);
  const active = artists.find(profile => profile.id === activeArtistId);
  const close = () => setOpen(false);
  return (
    <div className="backend-profile-footer" ref={root}>
      {open && <div className="backend-profile-popover" aria-label="Profile options">
        {artists.length > 0 && <div className="backend-profile-section">
          <div className="backend-profile-caption">Artist profiles</div>
          {artists.map(profile => onArtistChange ? (
            <button key={profile.id} type="button" className="backend-profile-action" aria-current={activeArtistId === profile.id ? "true" : undefined} onClick={() => { onArtistChange(profile.id); close(); }}>
              <Avatar name={profile.name} image={profile.profile_image_url} /><span className="backend-profile-text">{profile.name}</span>{activeArtistId === profile.id && <CheckIcon size={16} strokeLinecap="square" className="backend-profile-check" />}
            </button>
          ) : <Link key={profile.id} className="backend-profile-action" href={`/artists/dashboard?artist=${encodeURIComponent(profile.id)}`} onClick={close}><Avatar name={profile.name} image={profile.profile_image_url} /><span className="backend-profile-text">{profile.name}</span></Link>)}
        </div>}
        <div className="backend-profile-section">
          <Link className="backend-profile-action" href="/account/profile" onClick={close}><BackendSidebarGlyph name="profile" />My account</Link>
          <Link className="backend-profile-action" href="/account/support" onClick={close}><BackendSidebarGlyph name="support" />Report issue</Link>
          <Link className="backend-profile-action" href="/account/settings" onClick={close}><BackendSidebarGlyph name="settings" />Settings</Link>
          <button type="button" className="backend-profile-action" onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? "Dark appearance" : "Light appearance"}</button>
          <Link className="backend-profile-action" href={returnHref} onClick={close}>Return to website ↗</Link>
        </div>
        <div className="backend-profile-section">
          <button type="button" className="backend-profile-action backend-profile-danger" onClick={async () => { try { await signOut(); window.location.assign("/sign-in"); } catch { /* Keep the session intact if sign-out fails. */ } }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 4H4v16h6M9 12h12m-5-5 5 5-5 5"/></svg>Log out
          </button>
        </div>
      </div>}
      <button ref={trigger} type="button" className="backend-profile-trigger" aria-label="Profile options" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <AccountAvatar className="backend-profile-avatar" image={user?.imageUrl} fallback={user?.fallbackImageUrl} initials={accountInitials(user)} />
        <span className="backend-profile-text"><span>{name}</span>{active && <span className="backend-profile-detail">{active.name}{activeArtistDetail ? ` · ${activeArtistDetail}` : ""}</span>}</span>
        <svg className="backend-profile-more" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="8" cy="3" r="1.25"/><circle cx="8" cy="8" r="1.25"/><circle cx="8" cy="13" r="1.25"/></svg>
      </button>
    </div>
  );
}
