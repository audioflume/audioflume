"use client";

import { useUser } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import { supabaseAccountBrowser } from "@/lib/auth/supabaseAccountBrowser";
import { useAccountSession } from "@/context/AccountSessionContext";
import AccountAvatar, { accountInitials } from "@/components/AccountAvatar";
import { BackendIconButton } from "@/components/backend/BackendControls";
import EditIcon from "@/components/icons/EditIcon";
import { Button, Feedback, Input, ProfileImageUploader } from "../AccountUI";
import { useAccountProfile } from "../hooks/useAccountProfile";
import { formatDate } from "../accountUtils";
import styles from "./ProfileSection.module.css";

function GoogleConnectionRow({ connected }: { connected: boolean | null }) {
  if (connected === null) return <p>Checking connected accounts…</p>;
  if (!connected) return <p>No Google account connected.</p>;

  return (
    <div className={styles.profileRow}>
      <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.3H5.8a20 20 0 0 0 0 17.8z"/><path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8A19.2 19.2 0 0 0 24 4 20 20 0 0 0 5.8 15.1l6.8 5.3C14.2 15.6 18.7 12 24 12z"/></svg>
      <div className={styles.profileRowText}><strong>Google</strong><p>Connected for sign-in</p></div>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-label="Connected"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>
    </div>
  );
}

function ClerkConnectedAccounts() {
  const { user, isLoaded } = useUser();
  return <GoogleConnectionRow connected={isLoaded && user ? user.externalAccounts.some(account => ["google", "oauth_google"].includes(account.provider)) : null} />;
}

function SupabaseConnectedAccounts({ userId }: { userId: string }) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void supabaseAccountBrowser.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      if (error || !data.user || data.user.id !== userId) {
        setFailed(true);
        return;
      }
      setConnected(data.user.identities?.some(identity => identity.provider === "google") ?? false);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [userId]);

  if (failed) return <p>Connected accounts could not be loaded.</p>;
  return <GoogleConnectionRow connected={connected} />;
}

export default function ProfileSection() {
  const { user, provider } = useAccountSession();
  const [editing, setEditing] = useState<"profile" | "company" | null>(null);
  const [feedbackSection, setFeedbackSection] = useState<"profile" | "company" | null>("profile");
  const {
    profile,
    identityEmail,
    form,
    setForm,
    loadState,
    saving,
    message,
    profileChanged,
    saveProfile,
    resetProfileForm,
  } = useAccountProfile();

  const fullName = form.display_name || user?.fullName || "Audioflume Member";
  const email = identityEmail || user?.primaryEmailAddress?.emailAddress || "No email on file";
  const initials = accountInitials({ fullName: form.display_name || user?.fullName, firstName: form.first_name || user?.firstName, lastName: form.last_name || user?.lastName });

  const personalName = [form.first_name, form.last_name].filter(Boolean).join(" ") || user?.fullName || fullName;

  return (
    <div className={styles.profileLayout}>
      <form className={styles.profileGrid} onSubmit={async (event) => {
        event.preventDefault();
        if (!editing || saving || !profileChanged || loadState !== "ready") return;
        setFeedbackSection(editing);
        if (await saveProfile(event)) setEditing(null);
      }}>
        <section className={`filmwave-backend-section ${styles.profilePanel}`} aria-label="User profile">
          <div className={styles.profileIntro}>
            {editing === "profile" ? (
              <ProfileImageUploader
                initials={initials}
                value={form.avatar_url}
                fallbackSrc={user?.fallbackImageUrl ?? user?.imageUrl}
                onChange={(value) =>
                  setForm((current) => ({ ...current, avatar_url: value }))
                }
              />
            ) : (
              <AccountAvatar className="h-16 w-16 shrink-0 rounded-full text-[20px]" image={form.avatar_url} fallback={user?.fallbackImageUrl ?? user?.imageUrl} initials={initials} />
            )}
            <div className={styles.profileName}><h3>{fullName}</h3><p>Personal account</p></div>
            {editing !== "profile" ? (
              <div className={styles.profileAction}>
                <BackendIconButton type="button" colorOnly className="disabled:opacity-50" aria-label="Edit personal information" title="Edit personal information" disabled={loadState !== "ready" || editing !== null} onClick={() => {
                  setFeedbackSection(null);
                  setEditing("profile");
                }}><EditIcon /></BackendIconButton>
              </div>
            ) : null}
          </div>
          <div className={styles.profileGroup}>
            <h3>Personal information</h3>
            {editing === "profile" ? (
              <div className="mb-4 grid gap-4">
                <Input
                  label="First name"
                  value={form.first_name}
                  placeholder="First name"
                  onChange={(value) =>
                    setForm((current) => ({ ...current, first_name: value }))
                  }
                />
                <Input
                  label="Last name"
                  value={form.last_name}
                  placeholder="Last name"
                  onChange={(value) =>
                    setForm((current) => ({ ...current, last_name: value }))
                  }
                />
                <Input
                  label="Display name"
                  value={form.display_name}
                  placeholder="Display name"
                  onChange={(value) =>
                    setForm((current) => ({ ...current, display_name: value }))
                  }
                />
              </div>
            ) : (
              <div className={styles.profileField}><span className="filmwave-backend-field-label">Full name</span><p className="filmwave-backend-field-value">{personalName}</p></div>
            )}
            <div className={styles.profileField}><span className="filmwave-backend-field-label">Email address</span><p className="filmwave-backend-field-value">{email}</p></div>
            {editing === "profile" ? (
              <div className="mt-6 flex flex-wrap gap-2">
                <Button type="submit" disabled={saving || !profileChanged}>
                  {saving ? "Saving..." : "Save changes"}
                </Button>
                <Button subtle disabled={saving} onClick={() => {
                  resetProfileForm();
                  setEditing(null);
                  setFeedbackSection(null);
                }}>Cancel</Button>
              </div>
            ) : null}
            {message && feedbackSection === "profile" ? (
              <div className="mt-4">
                <Feedback tone={message.tone} message={message.text} />
              </div>
            ) : null}
          </div>
          <div className={styles.profileGroup}>
            <h3>Connected accounts</h3>
            {provider === "clerk" ? <ClerkConnectedAccounts /> : user?.id ? <SupabaseConnectedAccounts key={user.id} userId={user.id} /> : <GoogleConnectionRow connected={null} />}
          </div>
          <div className={styles.profileGroup}>
            <h3>Account management</h3>
            <div className={styles.profileRow}>
              <div className={styles.profileRowText}><strong>Delete account</strong><p>Permanently remove your account and personal information.</p></div>
              <button type="button" className={styles.accountButton} disabled title="Account deletion is not yet available">Delete account</button>
            </div>
          </div>
        </section>

        <div className={styles.profileSide}>
          <section className={`filmwave-backend-section ${styles.profilePanel}`} aria-label="Company and usage details">
            <div className={styles.detailsGroup}>
              <div className={styles.detailsHeader}>
                <h3>Company and usage details</h3>
                {editing !== "company" ? (
                  <BackendIconButton type="button" colorOnly className="disabled:opacity-50" aria-label="Edit company and usage details" title="Edit company and usage details" disabled={loadState !== "ready" || editing !== null} onClick={() => {
                    setFeedbackSection(null);
                    setEditing("company");
                  }}><EditIcon /></BackendIconButton>
                ) : null}
              </div>
              {editing === "company" ? (
                <div className="grid gap-4">
                  <Input
                    label="Company / studio"
                    value={form.company_name}
                    placeholder="Add company name"
                    onChange={(value) =>
                      setForm((current) => ({ ...current, company_name: value }))
                    }
                  />
                  <Input
                    label="Primary use"
                    value={form.primary_use}
                    placeholder="Documentary, commercial, YouTube..."
                    onChange={(value) =>
                      setForm((current) => ({ ...current, primary_use: value }))
                    }
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" disabled={saving || !profileChanged}>
                      {saving ? "Saving..." : "Save changes"}
                    </Button>
                    <Button subtle disabled={saving} onClick={() => {
                      resetProfileForm();
                      setEditing(null);
                      setFeedbackSection(null);
                    }}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className={styles.profileField}><span className="filmwave-backend-field-label">Company / studio</span><p className="filmwave-backend-field-value">{form.company_name || "Not set"}</p></div>
                  <div className={styles.profileField}><span className="filmwave-backend-field-label">Primary use</span><p className="filmwave-backend-field-value">{form.primary_use || "Not set"}</p></div>
                </>
              )}
              {message && feedbackSection === "company" ? (
                <div className="mt-4">
                  <Feedback tone={message.tone} message={message.text} />
                </div>
              ) : null}
            </div>
          </section>
          <section className={`filmwave-backend-section ${styles.profilePanel}`} aria-label="Membership details">
            <div className={styles.detailsGroup}>
              <h3>Membership details</h3>
              <div className={styles.profileField}><span className="filmwave-backend-field-label">Account type</span><p className="filmwave-backend-field-value">Audioflume Member</p></div>
              <div className={styles.profileField}><span className="filmwave-backend-field-label">Member since</span><p className="filmwave-backend-field-value">{formatDate(profile?.created_at)}</p></div>
            </div>
          </section>
        </div>
      </form>
    </div>
  );
}
