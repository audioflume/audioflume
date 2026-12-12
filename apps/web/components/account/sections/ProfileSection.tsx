"use client";

import { useAccountSession } from "@/context/AccountSessionContext";
import { accountInitials } from "@/components/AccountAvatar";
import { Button, Feedback, Input, ProfileImageUploader } from "../AccountUI";
import { useAccountProfile } from "../hooks/useAccountProfile";
import { formatDate } from "../accountUtils";

export default function ProfileSection() {
  const { user } = useAccountSession();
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

  return (
    <div className="max-w-[820px]">
      <h1 className="mb-6 font-[family-name:var(--font-aktiv-grotesk)] text-[28px] font-medium tracking-[-0.04em] text-[var(--text-primary)]">
        My profile
      </h1>

      <section className="flex items-center gap-5">
        <ProfileImageUploader
          size="large"
          initials={initials}
          value={form.avatar_url}
          fallbackSrc={user?.fallbackImageUrl ?? user?.imageUrl}
          onChange={(value) =>
            setForm((current) => ({ ...current, avatar_url: value }))
          }
        />
        <div className="min-w-0">
          <div className="truncate font-[family-name:var(--font-aktiv-grotesk)] text-[18px] font-medium tracking-[-0.03em] text-[var(--text-primary)]">
            {fullName}
          </div>
          <div className="mt-1 truncate text-[13px] text-[var(--text-muted)]">
            {email}
          </div>
        </div>
      </section>

      <section className="mt-12">
        <div className="mb-3">
          <h2 className="font-[family-name:var(--font-aktiv-grotesk)] text-[15px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
            Personal information
          </h2>
          <p className="mt-1 text-[13px] leading-5 text-[var(--text-muted)]">
            Manage your personal details and creative profile.
          </p>
        </div>

        <form onSubmit={saveProfile}>
          <div className="border-t border-[var(--border)]">
            <Input
              layout="row"
              label="First name"
              value={form.first_name}
              placeholder="First name"
              onChange={(value) =>
                setForm((current) => ({ ...current, first_name: value }))
              }
            />
            <Input
              layout="row"
              label="Last name"
              value={form.last_name}
              placeholder="Last name"
              onChange={(value) =>
                setForm((current) => ({ ...current, last_name: value }))
              }
            />
            <Input
              layout="row"
              label="Display name"
              value={form.display_name}
              placeholder="Display name"
              onChange={(value) =>
                setForm((current) => ({ ...current, display_name: value }))
              }
            />
            <Input layout="row" label="Email address" value={email} readOnly />
            <Input
              layout="row"
              label="Company / studio"
              value={form.company_name}
              placeholder="Add company name"
              onChange={(value) =>
                setForm((current) => ({ ...current, company_name: value }))
              }
            />
            <Input
              layout="row"
              label="Primary use"
              value={form.primary_use}
              placeholder="Documentary, commercial, YouTube..."
              onChange={(value) =>
                setForm((current) => ({ ...current, primary_use: value }))
              }
            />
          </div>

          <div className="mt-4 grid gap-3">
            {message ? (
              <Feedback tone={message.tone} message={message.text} />
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="submit"
                disabled={saving || !profileChanged || loadState === "loading"}
              >
                {saving ? "Saving..." : "Save changes"}
              </Button>
              <Button
                subtle
                disabled={saving || !profileChanged}
                onClick={resetProfileForm}
              >
                Cancel
              </Button>
            </div>
          </div>
        </form>
      </section>

      <section className="mt-12">
        <div className="mb-3">
          <h2 className="font-[family-name:var(--font-aktiv-grotesk)] text-[15px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
            Account details
          </h2>
        </div>

        <dl className="border-t border-[var(--border)]">
          <div className="grid gap-2 border-b border-[var(--border)] py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,360px)] sm:items-center sm:gap-6">
            <dt className="text-[13px] font-normal text-[var(--text-primary)]">Account type</dt>
            <dd className="text-[13px] font-normal text-[var(--text-secondary)]">
              Audioflume Member
            </dd>
          </div>
          <div className="grid gap-2 border-b border-[var(--border)] py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,360px)] sm:items-center sm:gap-6">
            <dt className="text-[13px] font-normal text-[var(--text-primary)]">Company / studio</dt>
            <dd className="text-[13px] font-normal text-[var(--text-secondary)]">
              {form.company_name || "Not set"}
            </dd>
          </div>
          <div className="grid gap-2 border-b border-[var(--border)] py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,360px)] sm:items-center sm:gap-6">
            <dt className="text-[13px] font-normal text-[var(--text-primary)]">Member since</dt>
            <dd className="text-[13px] font-normal text-[var(--text-secondary)]">
              {formatDate(profile?.created_at)}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
