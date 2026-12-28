"use client";

import Link from "next/link";
import { useLayoutEffect, useState, type ReactNode } from "react";
import { AudioflumeLogo, AudioflumeMark } from "@/components/LifetimeAccessCard";

function joinClasses(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

function ChevronRightIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
      <path d="M2.5 4L5.5 7L8.5 4" stroke="currentColor" strokeWidth="1" strokeLinecap="butt" strokeLinejoin="miter" />
    </svg>
  );
}

type BackendSidebarShellProps = {
  children: ReactNode;
  className?: string;
  bottom?: string;
  workspace?: boolean;
  footer?: ReactNode;
};

export function BackendSidebarShell({
  children,
  className = "",
  bottom = "0px",
  workspace = false,
  footer,
}: BackendSidebarShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [sidebarReady, setSidebarReady] = useState(false);
  const [animateToggle, setAnimateToggle] = useState(false);
  useLayoutEffect(() => {
    if (!workspace) return;
    try { setCollapsed(localStorage.getItem("audioflume:backend-sidebar-collapsed") === "true"); } catch {}
    setSidebarReady(true);
    const sync = (event: Event) => {
      const next = (event as CustomEvent<boolean>).detail;
      if (typeof next !== "boolean") return;
      setAnimateToggle(true);
      setCollapsed(next);
    };
    window.addEventListener("audioflume:backend-sidebar-change", sync);
    return () => window.removeEventListener("audioflume:backend-sidebar-change", sync);
  }, [workspace]);
  function toggleCollapsed() {
    const next = !collapsed;
    setAnimateToggle(true);
    setCollapsed(next);
    try { localStorage.setItem("audioflume:backend-sidebar-collapsed", String(next)); } catch {}
    window.dispatchEvent(new CustomEvent("audioflume:backend-sidebar-change", { detail: next }));
  }
  return (
    <>
      <style>{`
        .backend-sidebar-nav-icon {
          color: #585858;
        }

        :where(html.light, html[data-theme="light"]) .backend-sidebar-nav-icon {
          color: #9b9b9b;
        }
      `}</style>
      <aside
        className={joinClasses(
          workspace ? "backend-floating-sidebar w-[var(--admin-sidebar-width)]" : "sticky z-30 hidden w-[var(--admin-sidebar-width)] border-r-[1.25px] border-[var(--border)] bg-[var(--bg-primary)] md:flex md:flex-col",
          className,
        )}
        data-collapsed={workspace ? collapsed : undefined}
        data-sidebar-ready={workspace ? sidebarReady : undefined}
        data-animate-toggle={workspace && animateToggle ? "true" : undefined}
        style={workspace ? { "--backend-player-clearance": bottom } as React.CSSProperties : {
          top: "var(--filmwave-web-header-bottom, var(--filmwave-top-chrome-initial-bottom))",
          height: `calc(100dvh - var(--filmwave-web-header-bottom, var(--filmwave-top-chrome-initial-bottom)) - ${bottom})`,
          marginLeft: "calc(-1 * var(--admin-sidebar-width))",
          marginBottom: `calc(-1 * (100dvh - var(--filmwave-web-header-bottom, var(--filmwave-top-chrome-initial-bottom)) - ${bottom}))`,
        }}
      >
        {workspace && <div className="backend-workspace-brand">
          <Link className="backend-workspace-logo" href="/discover" aria-label="Audioflume — return to website">
            <span className="backend-brand-mark"><AudioflumeMark /></span>
            <span className="backend-brand-full"><AudioflumeLogo wordmarkOnly /></span>
          </Link>
          <button type="button" className="backend-collapse-toggle" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} onClick={toggleCollapsed}>
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true"><path d="M2.5 4L5.5 7L8.5 4" stroke="currentColor" strokeWidth="1" strokeLinecap="butt" strokeLinejoin="miter" /></svg>
          </button>
        </div>}
        {children}
        {workspace && footer}
      </aside>
    </>
  );
}

type BackendSidebarScrollAreaProps = {
  children: ReactNode;
  className?: string;
};

export function BackendSidebarScrollArea({
  children,
  className = "",
}: BackendSidebarScrollAreaProps) {
  return (
    <div
      className={joinClasses(
        "backend-sidebar-scroll flex flex-1 flex-col overflow-y-auto px-7 pb-8 pt-8",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function BackendSidebarHeading({ children }: { children: ReactNode }) {
  return (
    <div className="backend-sidebar-heading mb-[17px] px-3 font-[family-name:var(--font-aktiv-grotesk)] text-[11px] font-medium uppercase leading-none tracking-[0.02em] text-[var(--text-primary)]">
      {children}
    </div>
  );
}

type BackendSidebarGroupProps = {
  title: ReactNode;
  children: ReactNode;
  className?: string;
};

export function BackendSidebarGroup({
  title,
  children,
  className = "",
}: BackendSidebarGroupProps) {
  return (
    <div className={joinClasses("shrink-0", className)}>
      <BackendSidebarHeading>{title}</BackendSidebarHeading>
      <div className="flex flex-col gap-px">{children}</div>
    </div>
  );
}

type BackendSidebarNavItemProps = {
  href: string;
  children: ReactNode;
  active?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  className?: string;
  onClick?: () => void;
};

export function BackendSidebarNavItem({
  href,
  children,
  active = false,
  leading,
  trailing,
  className = "",
  onClick,
}: BackendSidebarNavItemProps) {
  return (
    <Link
      href={href}
      onClick={onClick}
      title={typeof children === "string" ? children : undefined}
      aria-current={active ? "page" : undefined}
      className={joinClasses(
        "backend-sidebar-item group flex h-[38px] w-full items-center gap-2.5 pl-3 pr-2 text-left text-[12.5px] font-normal transition-colors focus-visible:bg-[light-dark(var(--filmwave-web-search-field-light-surface),var(--filmwave-search-surface))] focus-visible:text-[var(--text-primary)] focus-visible:outline-none",
        active
          ? "bg-[light-dark(var(--filmwave-web-search-field-light-surface),var(--filmwave-search-surface))] text-[var(--text-primary)]"
          : "text-[var(--text-secondary)] hover:bg-[light-dark(var(--filmwave-web-search-field-light-surface),var(--filmwave-search-surface))] hover:text-[var(--text-primary)]",
        className,
      )}
    >
      {leading ? (
        <span
          className={joinClasses(
            "backend-sidebar-nav-icon flex h-4 w-4 shrink-0 items-center justify-center transition-colors",
            active
              ? "text-[var(--text-primary)]"
              : "group-hover:text-[var(--text-primary)] group-focus-visible:text-[var(--text-primary)]",
          )}
        >
          {leading}
        </span>
      ) : null}
      <span className="backend-sidebar-label min-w-0 flex-1 truncate">{children}</span>
      <span className="backend-sidebar-trailing ml-auto flex shrink-0 items-center gap-2">
        {trailing ? <span className="backend-sidebar-extra shrink-0">{trailing}</span> : null}
        <span
          className={joinClasses(
            "backend-sidebar-chevron inline-flex shrink-0 transition-opacity duration-[130ms]",
            active
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
          )}
          aria-hidden="true"
        >
          <ChevronRightIcon />
        </span>
      </span>
    </Link>
  );
}
