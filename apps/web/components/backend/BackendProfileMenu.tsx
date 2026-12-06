"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAccountSession } from "@/context/AccountSessionContext";
import { useTheme } from "@/context/ThemeContext";
import BackendSidebarGlyph from "./BackendSidebarGlyph";

type Profile = { id: string; name: string; profile_image_url?: string | null };
type Props = {
  profiles?: Profile[];
  activeArtistId?: string;
  activeArtistDetail?: string;
  onArtistChange?: (id: string) => void;
  unreadCount?: number;
  notificationsHref?: string;
};

function Avatar({ name, image }: { name: string; image?: string | null }) {
  return <span className="backend-profile-avatar">{image ? <img src={image} alt="" /> : name.slice(0, 1).toUpperCase()}</span>;
}

export default function BackendProfileMenu({ profiles, activeArtistId, activeArtistDetail, onArtistChange, unreadCount = 0, notificationsHref }: Props) {
  const { user, userId, signOut } = useAccountSession();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState<Profile[]>([]);
  const [membership, setMembership] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const name = user?.firstName || user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress || "Audioflume account";

  useEffect(() => {
    if (!open || !userId) return;
    const controller = new AbortController();
    fetch("/api/account/membership", { signal: controller.signal, cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (!controller.signal.aborted) setMembership(typeof data?.display?.plan_label === "string" ? data.display.plan_label : null); })
      .catch(() => {});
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
  }, [open, userId, profiles]);

  useEffect(() => { setAvailable([]); setMembership(null); setOpen(false); }, [userId]);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) { if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false); }
    function escape(event: KeyboardEvent) { if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); } }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  const artists = profiles ?? available;
  const active = artists.find(profile => profile.id === activeArtistId);
  const close = () => setOpen(false);
  return (
    <div className="backend-profile-footer" ref={root}>
      {open && <div className="backend-profile-popover" aria-label="Profile options">
        <div className="backend-profile-section">
          <div className="backend-profile-caption">Membership</div>
          <Link className="backend-profile-membership" href="/account/membership" onClick={close}>{membership ?? "View membership"}</Link>
        </div>
        {artists.length > 0 && <div className="backend-profile-section">
          <div className="backend-profile-caption">Artist profiles</div>
          {artists.map(profile => onArtistChange ? (
            <button key={profile.id} type="button" className="backend-profile-action" aria-current={activeArtistId === profile.id ? "true" : undefined} onClick={() => { onArtistChange(profile.id); close(); }}>
              <Avatar name={profile.name} image={profile.profile_image_url} /><span className="backend-profile-text">{profile.name}</span>{activeArtistId === profile.id && <span aria-hidden="true">✓</span>}
            </button>
          ) : <Link key={profile.id} className="backend-profile-action" href={`/artists/dashboard?artist=${encodeURIComponent(profile.id)}`} onClick={close}><Avatar name={profile.name} image={profile.profile_image_url} /><span className="backend-profile-text">{profile.name}</span></Link>)}
        </div>}
        <div className="backend-profile-section">
          <Link className="backend-profile-action" href="/account/profile" onClick={close}><BackendSidebarGlyph name="profile" />My account</Link>
          <Link className="backend-profile-action" href="/account/support" onClick={close}><BackendSidebarGlyph name="support" />Report issue</Link>
          <Link className="backend-profile-action" href="/account/settings" onClick={close}><BackendSidebarGlyph name="settings" />Settings</Link>
          <button type="button" className="backend-profile-action" onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? "Dark appearance" : "Light appearance"}</button>
          <Link className="backend-profile-action" href="/discover" onClick={close}>Return to website ↗</Link>
        </div>
        <div className="backend-profile-section">
          <button type="button" className="backend-profile-action backend-profile-danger" onClick={async () => { try { await signOut(); window.location.assign("/sign-in"); } catch { /* Keep the session intact if sign-out fails. */ } }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 4H4v16h6M9 12h12m-5-5 5 5-5 5"/></svg>Log out
          </button>
        </div>
      </div>}
      <button ref={trigger} type="button" className="backend-profile-trigger" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <Avatar name={name} image={user?.imageUrl} />
        <span className="backend-profile-text"><span>{name}</span>{active && <span className="backend-profile-detail">{active.name}{activeArtistDetail ? ` · ${activeArtistDetail}` : ""}</span>}</span>
        <svg className="backend-profile-more" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="8" cy="3" r="1.25"/><circle cx="8" cy="8" r="1.25"/><circle cx="8" cy="13" r="1.25"/></svg>
      </button>
      {unreadCount > 0 && notificationsHref && <Link className="backend-profile-action backend-profile-notification" href={notificationsHref} onClick={close}>{unreadCount} unread notification{unreadCount === 1 ? "" : "s"}</Link>}
    </div>
  );
}
