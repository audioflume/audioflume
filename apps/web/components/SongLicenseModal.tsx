"use client";

import { useEffect, useState } from "react";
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
  const premium = song.licenseType === "premium";
  const custom = premium || usage === "custom";
  const { isLoaded, userId } = useAccountSession();
  const [membershipCheck, setMembershipCheck] = useState<{ userId: string; status: "active" | "inactive" | "error" } | null>(null);
  const [membershipRetry, setMembershipRetry] = useState(0);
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

  const selectedUsage = USAGES.find((option) => option.value === usage);
  const subject = encodeURIComponent("Audioflume licensing enquiry");
  const body = encodeURIComponent([
    "I'd like to enquire about licensing this track:",
    "",
    "Track: " + song.title,
    "Artist: " + song.artist,
    "Track ID: " + song.id,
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
            {premium ? <div className={styles.premiumBadge}><PremiumLabel /></div> : null}
          </div>
        </div>
        {!review ? (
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
            <button type="button" className={styles.backButton} onClick={() => setReview(false)}><svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M8 2.5 4.5 6 8 9.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>Back</button>
            <div className={styles.reviewDetails}>
              <h2 className={styles.heading}>{custom ? "Request a license." : hasActiveMembership ? "Manage your membership." : "Select a membership to continue."}</h2>
              {usage === "custom" && (
                <div className={styles.group}>
                  <h3 id="license-use-case-label">Use case</h3>
                  <div className={styles.selectWrap}>
                    <select id="license-use-case" aria-labelledby="license-use-case-label" className={`${styles.field} ${styles.select}`} value={extendedUse} onChange={(event) => setExtendedUse(event.target.value)}>
                      <option value="">Select a use case</option>
                      {EXTENDED_USES.map((useCase) => <option key={useCase} value={useCase}>{useCase}</option>)}
                    </select>
                    <svg className={styles.selectChevron} width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m2.5 4.5 3.5 3.5 3.5-3.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </div>
                  {extendedUse === "Custom" && (
                    <textarea className={styles.field} aria-label="Describe your intended use" placeholder="Describe your intended use" value={customUse} onChange={(event) => setCustomUse(event.target.value)} maxLength={2000} rows={3} />
                  )}
                </div>
              )}
              {!custom && (
                membershipStatus === "loading" ? (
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
