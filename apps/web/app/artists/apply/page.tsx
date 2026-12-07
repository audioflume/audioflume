import { SignIn } from "@clerk/nextjs";
import { currentUser } from "@clerk/nextjs/server";
import { resolveAccountOwner } from "@/lib/auth/resolveAccountOwner";
import { selectAccountAuthProvider } from "@/lib/auth/selectAccountAuthProvider";

import Footer from "@/components/Footer";
import ArtistOnboardingScene from "@/components/artists/ArtistOnboardingScene";
import ArtistApplicationForm from "@/components/artists/ArtistApplicationForm";

export const dynamic = "force-dynamic";

export default async function ArtistApplyPage() {
  const provider = selectAccountAuthProvider(process.env.AUDIOFLUME_ACCOUNT_AUTH_PROVIDER);
  const signedIn = provider === "clerk"
    ? Boolean((await currentUser())?.id)
    : Boolean((await resolveAccountOwner()).userId);

  return (
    <main className="artist-apply-page-root flex min-h-screen flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <style>{`
        body:has(.artist-apply-page-root) {
          display: flex;
          min-height: 100dvh;
          flex-direction: column;
        }

        .artist-apply-page-root {
          width: 100%;
          flex: 1 0 auto;
        }

        .artist-apply-page-root form > section > div:last-child .filmwave-backend-button {
          height: 50px;
          min-width: 110px;
          border-radius: 0;
          padding-right: 28px;
          padding-left: 28px;
          font-size: 14px;
          font-weight: 400;
        }

        html:not(.light):not([data-theme="light"]) .artist-application-form-panel {
          box-shadow: none;
        }

      `}</style>
      <ArtistOnboardingScene title="Join Audioflume as an artist.">
        {signedIn ? (
          <ArtistApplicationForm />
        ) : (
          <div className="artist-claim-panel-shell relative z-10">
            <section className="artist-claim-panel-surface overflow-hidden px-[50px] pb-[50px] pt-6">
              <div className="flex w-full justify-center">
                {provider === "clerk" ? (
                  <SignIn
                    routing="hash"
                    forceRedirectUrl="/artists/apply"
                    signUpForceRedirectUrl="/artists/apply"
                  />
                ) : (
                  <a
                    href="/sign-in?redirect_url=%2Fartists%2Fapply"
                    className="inline-flex h-10 items-center justify-center rounded-none border-[1.25px] border-[var(--text-primary)] bg-[var(--text-primary)] px-4 text-[12px] font-normal text-[var(--bg-primary)]"
                  >
                    Sign in to apply as an artist
                  </a>
                )}
              </div>
            </section>
          </div>
        )}
      </ArtistOnboardingScene>

      <section className="mt-auto">
        <Footer playerPadding={false} showTopBorder={false} flushBottom />
      </section>
    </main>
  );
}
