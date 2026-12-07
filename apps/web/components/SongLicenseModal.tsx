"use client";

import { useEffect, useRef, useState } from "react";
import { useAccountSession } from "@/context/AccountSessionContext";
import Link from "next/link";
import ModalShell from "@/components/ModalShell";
import PremiumLabel from "@/components/PremiumLabel";
import ArrowUpRightIcon from "@/components/icons/ArrowUpRightIcon";
import type { Song } from "@/lib/types";
import styles from "./SongLicenseModal.module.css";

const USAGES = [
  { value: "standard", title: "Online & client projects", description: "Web, social, YouTube and everyday client work." },
  { value: "custom", title: "Extended or custom use", description: "Broadcast, cinema, larger campaigns or other specialized needs." },
] as const;

const EXTENDED_USES = ["Television", "Cinema", "Broadcast advertising", "Large commercial campaign", "Custom"] as const;

export default function SongLicenseModal({ song, onClose }: { song: Song; onClose: () => void }) {
  const [usage, setUsage] = useState<string>("");
  const [review, setReview] = useState(false);
  const [extendedUse, setExtendedUse] = useState("");
  const [customUse, setCustomUse] = useState("");
  const [useCaseOpen, setUseCaseOpen] = useState(false);
  const useCaseRef = useRef<HTMLDivElement>(null);
  const useCaseButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!useCaseOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !useCaseRef.current?.contains(event.target)) setUseCaseOpen(false);
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setUseCaseOpen(false);
      useCaseButtonRef.current?.focus();
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleEscape, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape, true);
    };
  }, [useCaseOpen]);
  const premium = song.licenseType === "premium";
  const [premiumPrice, setPremiumPrice] = useState<number | null>(null);
  useEffect(() => {
    setPremiumPrice(null);
    if (!premium) return;
    const controller = new AbortController();
    fetch(`/api/songs/${encodeURIComponent(song.id)}/premium-price`, { cache: "no-store", signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!controller.signal.aborted) setPremiumPrice(data?.premium_price_cents ?? null); })
      .catch(() => {});
    return () => controller.abort();
  }, [premium, song.id]);
  const priceLabel = premiumPrice === null ? null : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(premiumPrice / 100) + " USD";
  const custom = premium || usage === "custom";
  const { isLoaded, userId } = useAccountSession();
  const [membershipCheck, setMembershipCheck] = useState<{ userId: string; status: "active" | "inactive" | "error" } | null>(null);
  const [membershipRetry, setMembershipRetry] = useState(0);
  const [licenseResult, setLicenseResult] = useState<{ userId: string; id: string } | null>(null);
  const [licenseError, setLicenseError] = useState("");
  const [issuing, setIssuing] = useState(false);
  const issued = licenseResult?.userId === userId && Boolean(licenseResult?.id);
  const membershipStatus = !isLoaded ? "loading" : !userId ? "inactive" : membershipCheck?.userId === userId ? membershipCheck.status : "loading";
  const hasActiveMembership = membershipStatus === "active";

  useEffect(() => {
    if (!review || custom || !isLoaded || !userId) return;
    const controller = new AbortController();
    let active = true;
    setMembershipCheck(null);
    void (async () => {
      try {
        const response = await fetch("/api/account/membership?existing=1", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Membership lookup failed");
        const { membership } = await response.json();
        const isActive = membership?.plan_key !== "free" && (
          membership?.status === "lifetime" ||
          (membership?.status === "active" && (!membership.current_period_end || Date.parse(membership.current_period_end) > Date.now()))
        );
        if (active) setMembershipCheck({ userId, status: isActive ? "active" : "inactive" });
      } catch {
        if (active) setMembershipCheck({ userId, status: "error" });
      }
    })();
    return () => { active = false; controller.abort(); };
  }, [review, custom, isLoaded, userId, membershipRetry]);

  useEffect(() => {
    if (!review || custom || !hasActiveMembership || !userId || issued) return;
    let active = true;
    setIssuing(true);
    setLicenseError("");
    void (async () => {
      try {
        const response = await fetch("/api/account/licenses", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ songId: song.id }),
        });
        const payload = await response.json();
        if (!response.ok || !payload.license?.id) throw new Error(payload.error || "Unable to generate license.");
        if (active) setLicenseResult({ userId, id: payload.license.id });
      } catch (error) {
        if (active) setLicenseError(error instanceof Error ? error.message : "Unable to generate license.");
      } finally {
        if (active) setIssuing(false);
      }
    })();
    return () => { active = false; };
  }, [review, custom, hasActiveMembership, userId, song.id, issued, membershipRetry]);

  const selectedUsage = USAGES.find((option) => option.value === usage);
  const subject = encodeURIComponent("Audioflume licensing enquiry");
  const body = encodeURIComponent([
    "I'd like to enquire about licensing this track:",
    "",
    "Track: " + song.title,
    "Artist: " + song.artist,
    "Track ID: " + song.id,
    ...(premium && usage === "standard" && priceLabel ? ["Listed price: " + priceLabel] : []),
    "Intended use: " + (selectedUsage?.title ?? ""),
    ...(usage === "custom" && extendedUse ? ["Use case: " + (extendedUse === "Custom" ? customUse.trim() : extendedUse)] : []),
    "",
    "Project details:",
  ].join("\n"));

  return (
    <ModalShell isOpen title="License music" onClose={onClose}
      closeLabel="Close licensing modal" maxWidth="max-w-[720px]" maxHeight="850px"
      headerHeight="88px" bodyScroll bodyClassName="px-6 pb-0">
      <div className={styles.content}>
        <div className={styles.track}>
          {song.coverArt ? <img className={styles.cover} src={song.coverArt} alt="" /> : <span className={styles.cover} aria-hidden="true" />}
          <div className={styles.trackCopy}>
            <h3 className="filmwave-song-title" title={song.title}>{song.title}</h3>
            <p className="filmwave-song-artist">{song.artist}</p>
            {premium ? <div className={styles.premiumBadge}><PremiumLabel />{priceLabel && <span className="ml-2 text-xs text-[var(--text-secondary)]">{priceLabel} · Online &amp; client projects</span>}</div> : null}
          </div>
        </div>
        {issued && review && !custom ? (
          <div className={styles.reviewDetails}>
            <h2 className={styles.heading}>License generated.</h2>
            <p className={styles.intro}>Your license for online &amp; client projects has been saved to My Licenses.</p>
            <p className={styles.note}>License reference: {licenseResult?.id}</p>
            <Link className={styles.primary} href="/licenses" onClick={onClose}>View My Licenses <ArrowUpRightIcon size={16} /></Link>
          </div>
        ) : !review ? (
          <>
            <div className={styles.group} role="group" aria-label="Intended use">
              <h3>Intended use</h3>
              <div className={styles.options}>
                {USAGES.map((option) => (
                  <button key={option.value} type="button" className={styles.option}
                    aria-pressed={usage === option.value} onClick={() => setUsage(option.value)}>
                    <span><strong>{option.title}</strong><small>{option.description}</small></span>
                    <span className={styles.radio} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
            <button className={styles.primary} type="button" disabled={!usage} onClick={() => setReview(true)}>Continue <ArrowUpRightIcon size={16} /></button>
          </>
        ) : (
          <>
            <button type="button" className={styles.backButton} disabled={issuing} onClick={() => { setUseCaseOpen(false); setReview(false); }}><svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M8 2.5 4.5 6 8 9.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>Back</button>
            <div className={styles.reviewDetails}>
              <h2 className={styles.heading}>{custom ? "Request a license." : hasActiveMembership ? "Generate your license." : "Select a membership to continue."}</h2>
              {usage === "custom" && (
                <div className={styles.group}>
                  <h3 id="license-use-case-label">Use case</h3>
                  <div className={styles.selectWrap} ref={useCaseRef} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setUseCaseOpen(false); }}>
                    <button ref={useCaseButtonRef} id="license-use-case" type="button" aria-labelledby="license-use-case-label license-use-case-value" aria-expanded={useCaseOpen} aria-controls="license-use-case-options" className={`${styles.field} ${styles.select}`} onClick={() => setUseCaseOpen((open) => !open)} onKeyDown={(event) => {
                      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                        event.preventDefault();
                        setUseCaseOpen(true);
                        requestAnimationFrame(() => {
                          const options = useCaseRef.current?.querySelectorAll<HTMLButtonElement>("[data-use-case]");
                          if (!options?.length) return;
                          options[event.key === "ArrowDown" ? 0 : options.length - 1]?.focus();
                        });
                      }
                    }}>
                      <span id="license-use-case-value">{extendedUse || "Select a use case"}</span>
                      <svg className={styles.selectChevron} width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m2.5 4.5 3.5 3.5 3.5-3.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                    {useCaseOpen && (
                      <div id="license-use-case-options" role="group" aria-labelledby="license-use-case-label" className={styles.selectOptions} onKeyDown={(event) => {
                        const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-use-case]"));
                        const index = options.indexOf(document.activeElement as HTMLButtonElement);
                        if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
                          event.preventDefault();
                          const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
                          options[next]?.focus();
                        }
                      }}>
                        {EXTENDED_USES.map((useCase) => (
                          <button key={useCase} type="button" data-use-case aria-pressed={extendedUse === useCase} className={styles.selectOption} onClick={() => {
                            setExtendedUse(useCase);
                            setUseCaseOpen(false);
                            useCaseButtonRef.current?.focus();
                          }}>{useCase}</button>
                        ))}
                      </div>
                    )}
                  </div>
                  {extendedUse === "Custom" && (
                    <textarea className={styles.field} aria-label="Describe your intended use" placeholder="Describe your intended use" value={customUse} onChange={(event) => setCustomUse(event.target.value)} maxLength={2000} rows={3} />
                  )}
                </div>
              )}
              {!custom && (
                hasActiveMembership ? (
                  licenseError ? <><p role="alert" className={styles.note}>{licenseError}</p><button className={styles.primary} type="button" onClick={() => setMembershipRetry((value) => value + 1)}>Retry license generation</button></> : <button className={styles.primary} type="button" disabled>{issuing ? "Generating license…" : "Preparing license…"}</button>
                ) : membershipStatus === "loading" ? (
                  <button className={styles.primary} type="button" disabled>Checking membership…</button>
                ) : membershipStatus === "error" ? (
                  <button className={styles.primary} type="button" onClick={() => setMembershipRetry((value) => value + 1)}>Retry membership check</button>
                ) : (
                  <Link className={styles.primary} href={hasActiveMembership ? "/account/membership" : "/pricing"} onClick={onClose}>{hasActiveMembership ? "Manage existing membership" : "Explore memberships"} <ArrowUpRightIcon size={16} /></Link>
                )
              )}
            </div>
            {custom && (
              <a className={styles.primary} aria-disabled={usage === "custom" && (!extendedUse || (extendedUse === "Custom" && !customUse.trim()))} href={usage === "custom" && (!extendedUse || (extendedUse === "Custom" && !customUse.trim())) ? undefined : `mailto:hello@filmwave.io?subject=${subject}&body=${body}`}>Contact licensing <ArrowUpRightIcon size={16} /></a>
            )}
            <p className={styles.note}>Coverage and eligibility must be confirmed under the applicable license terms. This selection does not issue a license or authorize a download.</p>
          </>
        )}
        <div className={styles.footer}>
          <span>Need assistance? <a href={`mailto:hello@filmwave.io?subject=${subject}&body=${body}`}>Contact support</a></span>
          <Link href="/artists/licensing" onClick={onClose}>Licensing information</Link>
        </div>
      </div>
    </ModalShell>
  );
}
