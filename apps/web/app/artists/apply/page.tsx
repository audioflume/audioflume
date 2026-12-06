import Footer from "@/components/Footer";
import ArtistOnboardingScene from "@/components/artists/ArtistOnboardingScene";
import ArtistApplicationForm from "@/components/artists/ArtistApplicationForm";

export default function ArtistApplyPage() {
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
          height: 40px;
          border-radius: 0;
          padding-right: 24px;
          padding-left: 24px;
          font-size: 12px;
          font-weight: 400;
        }

        html:not(.light):not([data-theme="light"]) .artist-application-form-panel {
          background: #151515;
          box-shadow: none;
        }

      `}</style>
      <ArtistOnboardingScene title="Join Audioflume as an artist.">
        <ArtistApplicationForm />
      </ArtistOnboardingScene>

      <section className="mt-auto">
        <Footer playerPadding={false} showTopBorder={false} flushBottom />
      </section>
    </main>
  );
}
