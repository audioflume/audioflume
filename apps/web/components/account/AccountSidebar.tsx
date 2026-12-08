"use client";

import { useAccountSession } from "@/context/AccountSessionContext";
import { usePathname } from "next/navigation";
import BackendProfileMenu from "@/components/backend/BackendProfileMenu";
import { Fragment, useEffect, useState } from "react";
import {
  BackendSidebarHeading,
  BackendSidebarNavItem,
  BackendSidebarScrollArea,
  BackendSidebarShell,
} from "@/components/backend/BackendSidebar";
import BackendSidebarGlyph from "@/components/backend/BackendSidebarGlyph";
import GearIcon from "@/components/icons/GearIcon";
import { usePlayer } from "@/context/PlayerContext";
import { useArtistInvites } from "@/context/ArtistInvitesContext";
import {
  UserMenuGlyph,
  type UserMenuGlyphName,
} from "@filmwave/shared";
import { navItems } from "./accountData";
import type { AccountSection } from "./accountTypes";

const ACCOUNT_NOTIFICATIONS_CHANGED_EVENT =
  "audioflume:account-notifications-changed";

const iconBySection: Record<
  Exclude<AccountSection, "notifications">,
  UserMenuGlyphName
> = {
  profile: "profile",
  settings: "settings",
  membership: "membership",
  payment: "payment",
  security: "security",
  support: "support",
};

function InviteCountBadge({ count }: { count: number }) {
  return (
    <span
      className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--danger)] px-1.5 text-[10px] font-medium leading-none text-[var(--danger-contrast)]"
      aria-label={`${count} pending artist ${count === 1 ? "invitation" : "invitations"}`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export default function AccountSidebar() {
  const pathname = usePathname();
  const { currentSong } = usePlayer();
  const { user } = useAccountSession();
  const { pendingInviteCount } = useArtistInvites();
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadNotificationCount() {
      try {
        const response = await fetch("/api/account/notifications", {
          cache: "no-store",
        });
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

    function handleNotificationCountChange(event: Event) {
      const customEvent = event as CustomEvent<{ unreadCount?: number }>;
      const unreadCount = customEvent.detail?.unreadCount;

      if (typeof unreadCount === "number") {
        setNotificationUnreadCount(unreadCount);
        return;
      }

      void loadNotificationCount();
    }

    void loadNotificationCount();
    window.addEventListener(
      ACCOUNT_NOTIFICATIONS_CHANGED_EVENT,
      handleNotificationCountChange,
    );

    return () => {
      cancelled = true;
      window.removeEventListener(
        ACCOUNT_NOTIFICATIONS_CHANGED_EVENT,
        handleNotificationCountChange,
      );
    };
  }, [pathname, user?.id]);

  return (
    <BackendSidebarShell workspace bottom={currentSong ? "var(--filmwave-player-height, 72px)" : "0px"} footer={<BackendProfileMenu />}>
      <BackendSidebarScrollArea>
        <div className="pb-8">
          <BackendSidebarHeading>Account</BackendSidebarHeading>
          <div className="flex flex-col gap-px">
            {navItems.map((item) => (
              <Fragment key={item.href}>
                <BackendSidebarNavItem
                  href={item.href}
                  active={pathname === item.href}
                  trailing={item.section === "notifications" && notificationUnreadCount > 0 ? <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--danger)] px-1.5 text-[10px] font-medium leading-none text-[var(--danger-contrast)]" aria-label={`${notificationUnreadCount} unread notifications`}>{notificationUnreadCount > 99 ? "99+" : notificationUnreadCount}</span> : null}
                  leading={
                    item.section === "notifications" ? (
                      <BackendSidebarGlyph name="notifications" />
                    ) : item.section === "settings" ? (
                      <GearIcon />
                    ) : (
                      <UserMenuGlyph name={iconBySection[item.section]} />
                    )
                  }
                >
                  {item.label}
                </BackendSidebarNavItem>

                {item.section === "profile" && pendingInviteCount > 0 ? (
                  <BackendSidebarNavItem
                    href="/artists/claim"
                    active={pathname === "/artists/claim"}
                    leading={<UserMenuGlyph name="profile" />}
                    trailing={<InviteCountBadge count={pendingInviteCount} />}
                  >
                    Artist Invitation
                  </BackendSidebarNavItem>
                ) : null}
              </Fragment>
            ))}
          </div>
        </div>
      </BackendSidebarScrollArea>
    </BackendSidebarShell>
  );
}
