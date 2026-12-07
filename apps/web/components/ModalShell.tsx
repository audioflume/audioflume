"use client";

import { ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePlayer } from "@/context/PlayerContext";
import styles from "./ModalShell.module.css";

type ModalShellProps = {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: string;
  maxHeight?: string;
  closeLabel?: string;
  centerTitle?: boolean;
  bodyScroll?: boolean;
  bodyClassName?: string;
  contentClassName?: string;
  footerClassName?: string;
  headerContent?: ReactNode;
  inputCorners?: "square" | "rounded";
  contentCorners?: "square" | "rounded";
  background?: string;
  headerHeight?: string;
  bodyOverflow?: "hidden" | "visible";
};

export default function ModalShell({
  isOpen,
  title,
  onClose,
  children,
  footer,
  maxWidth = "max-w-[600px]",
  maxHeight = "506px",
  closeLabel = "Close modal",
  centerTitle = true,
  bodyScroll = false,
  bodyClassName,
  contentClassName = "",
  footerClassName = "",
  headerContent,
  inputCorners = "square",
  contentCorners = "square",
  background = "var(--bg-primary)",
  headerHeight = "96px",
  bodyOverflow = "visible",
}: ModalShellProps) {
  const { currentSong } = usePlayer();
  const playerVisible = !!currentSong;
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || !mounted) return;

    const dialog = dialogRef.current;
    if (!dialog) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusableSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const focusFrame = window.requestAnimationFrame(() => {
      if (!dialog) return;
      const firstFocusable = dialog.querySelector<HTMLElement>(focusableSelector);
      (firstFocusable ?? dialog).focus();
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (!dialog) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(focusableSelector),
      ).filter((element) => !element.hasAttribute("disabled"));

      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", handleKeyDown);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [isOpen, mounted]);

  useLayoutEffect(() => {
    if (!isOpen || !mounted) return;
    const body = bodyRef.current;
    if (!body) return;

    const fadeAttribute = "data-modal-bottom-fade";
    const observed = new Set<Element>();
    const faded = new Set<HTMLElement>();
    let frame = 0;

    function update() {
      if (!body) return;
      const nextObserved = new Set<Element>([body]);
      const nextFaded = new Set<HTMLElement>();
      const candidates = [body, ...Array.from(body.querySelectorAll<HTMLElement>("div, section, ul, ol, article, main"))];

      for (const element of candidates) {
        const computed = getComputedStyle(element);
        if (!["auto", "scroll", "overlay"].includes(computed.overflowY)) continue;
        nextObserved.add(element);
        for (const child of element.children) nextObserved.add(child);

        // Preserve any fade or mask already supplied by the individual modal.
        if (!faded.has(element) && computed.maskImage !== "none") continue;
        const remaining = element.scrollHeight - element.clientHeight - Math.max(0, element.scrollTop);
        if (element.clientHeight > 50 && remaining > 1) {
          nextFaded.add(element);
          if (!element.hasAttribute(fadeAttribute)) element.setAttribute(fadeAttribute, "");
        }
      }

      for (const element of faded) {
        if (!nextFaded.has(element)) element.removeAttribute(fadeAttribute);
      }
      faded.clear();
      for (const element of nextFaded) faded.add(element);
      for (const element of observed) {
        if (!nextObserved.has(element)) {
          resize.unobserve(element);
          observed.delete(element);
        }
      }
      for (const element of nextObserved) {
        if (!observed.has(element)) {
          resize.observe(element);
          observed.add(element);
        }
      }
    }

    function schedule() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    }

    const resize = new ResizeObserver(schedule);
    const mutations = new MutationObserver(schedule);
    mutations.observe(body, {
      subtree: true, childList: true, characterData: true,
      attributes: true, attributeFilter: ["class", "style", "hidden"],
    });
    body.addEventListener("scroll", schedule, true);
    body.addEventListener("load", schedule, true);
    update();

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutations.disconnect();
      body.removeEventListener("scroll", schedule, true);
      body.removeEventListener("load", schedule, true);
      for (const element of faded) element.removeAttribute(fadeAttribute);
    };
  }, [isOpen, mounted]);

  if (!isOpen || !mounted) return null;

  const modalMaxHeight = playerVisible
    ? `min(${maxHeight}, calc(100vh - 128px))`
    : `min(${maxHeight}, calc(100vh - 64px))`;

  const defaultBodyClassName = footer ? "px-5 pb-2" : "px-5 pb-5";
  const inputCornerClassName =
    inputCorners === "rounded"
      ? "[&_input:not([type=file])]:rounded-[7px]"
      : "[&_input:not([type=file])]:rounded-none";
  const contentCornerClassName =
    contentCorners === "rounded" ? "rounded-[3px]" : "rounded-none";

  const modal = (
    <div
      onClick={onClose}
      className={`fixed inset-0 z-[200] flex items-center justify-center overflow-y-auto bg-[var(--modal-backdrop)] px-4 ${styles.backdrop}`}
      style={{
        paddingTop: "32px",
        paddingBottom: playerVisible ? "96px" : "32px",
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headerContent ? undefined : titleId}
        aria-label={headerContent ? title : undefined}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`relative my-auto flex w-full ${maxWidth} flex-col overflow-hidden ${contentCornerClassName} border-0 ${contentClassName} ${styles.dialog}`}
        style={{
          maxHeight: modalMaxHeight,
          background,
          boxShadow: "0 28px 80px rgba(0, 0, 0, 0.24)",
        }}
      >
        <div
          className={
            headerContent
              ? "flex h-[60px] flex-shrink-0 items-center px-5 pr-14"
              : `flex flex-shrink-0 flex-col justify-center px-6 pr-16 ${
                  centerTitle ? "items-center text-center" : "items-start text-left"
                }`
          }
          style={headerContent ? undefined : { height: headerHeight }}
        >
          {headerContent || (
            <h2
              id={titleId}
              className={`min-w-0 font-[family-name:var(--font-aktiv-grotesk)] text-[1.5rem] font-light leading-none tracking-[-0.035em] text-[var(--text-primary)] ${
                centerTitle
                  ? "absolute left-1/2 -translate-x-1/2 whitespace-nowrap"
                  : ""
              }`}
            >
              {title}
            </h2>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="filmwave-modal-close absolute right-5 top-5 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border-0 p-0 text-[var(--text-secondary)] transition-colors duration-150"
          aria-label={closeLabel}
        >
          <svg width="15" height="15" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path
              d="m2.25 2.25 7.5 7.5M9.75 2.25l-7.5 7.5"
              stroke="currentColor"
              strokeWidth="0.9"
            />
          </svg>
        </button>

        <div
          ref={bodyRef}
          className={`${styles.scrollBody} min-h-0 flex-1 ${bodyClassName ?? defaultBodyClassName} ${
            bodyScroll
              ? "overflow-y-auto"
              : bodyOverflow === "visible"
                ? "overflow-visible"
                : "overflow-hidden"
          } [&_label]:text-[var(--text-secondary)] ${inputCornerClassName} [&_input:not([type=file])]:border-[var(--border)] [&_input:not([type=file]):not([data-transparent-input])]:bg-[var(--filmwave-menu-bg)] [&_input:not([type=file])]:outline-none [&_input:not([type=file])]:focus:border-[var(--border)] [&_textarea]:rounded-none [&_textarea]:border-[var(--border)] [&_textarea]:bg-[var(--filmwave-menu-bg)] [&_textarea]:outline-none [&_textarea]:focus:border-[var(--border)]`}
        >
          {children}
        </div>

        {footer && (
          <div
            className={`flex flex-shrink-0 items-center gap-2 px-5 pb-5 pt-2 ${
              footerClassName || "justify-end"
            } [&>button]:rounded-none`}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
