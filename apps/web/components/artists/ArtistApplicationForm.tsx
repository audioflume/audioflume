"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./ArtistOnboardingScene.module.css";
import UploadIcon from "@/components/icons/UploadIcon";

type Application = { id: string; name: string; status: string };
type ApplicationResponse = { applications?: Application[]; application?: Application; error?: string };
type SampleUploadResponse = { upload?: { key: string; url: string; file_name: string; size_bytes: number }; error?: string };
const TOTAL_STEPS = 5;
const MAX_SAMPLE_FILES = 4;

function SpotifyIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path
        fill="currentColor"
        d="M32,0C14.3,0,0,14.34,0,32s14.34,32,32,32,32-14.34,32-32S49.66,0,32,0ZM46.68,46.18c-.57.96-1.8,1.22-2.75.65-7.53-4.59-16.98-5.62-28.14-3.1-1.07.23-2.14-.42-2.37-1.49s.42-2.14,1.49-2.37c12.2-2.79,22.67-1.61,31.08,3.56.95.57,1.26,1.79.69,2.74,0,0,0,0,0,.01h0ZM50.58,37.47c-.73,1.19-2.26,1.53-3.44.84-8.6-5.28-21.72-6.81-31.89-3.75-1.34.38-2.71-.34-3.1-1.64-.38-1.34.34-2.71,1.68-3.1,11.62-3.52,26.07-1.83,35.98,4.24,1.15.69,1.49,2.22.76,3.4h0ZM50.92,28.37c-10.32-6.12-27.34-6.69-37.2-3.71-1.57.5-3.25-.42-3.75-1.99s.42-3.25,1.99-3.75c11.32-3.44,30.13-2.75,41.98,4.28,1.42.84,1.87,2.68,1.03,4.09-.76,1.45-2.64,1.91-4.05,1.07h0Z"
      />
    </svg>
  );
}


function InstagramIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="17.4" cy="6.7" r="1" fill="currentColor" />
    </svg>
  );
}

function parseMusicLink(value: string) {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

function isSpotifyArtistLink(url: URL | null) {
  return Boolean(url && url.hostname === "open.spotify.com" && /^\/(?:intl-[a-z-]+\/)?artist\/[a-zA-Z0-9]+\/?$/.test(url.pathname));
}

export default function ArtistApplicationForm() {
  const [step, setStep] = useState(0);
  const [spotifyMode, setSpotifyMode] = useState(false);
  const [spotifyProfile, setSpotifyProfile] = useState<{ name: string; imageUrl: string | null; url: string } | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupFailed, setLookupFailed] = useState(false);
  const lookupBusy = useRef(false);
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [notes, setNotes] = useState("");
  const [instagramLink, setInstagramLink] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [pending, setPending] = useState<Application | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(true);
  const [transitioning, setTransitioning] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const busy = useRef(false);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/artists/apply", { cache: "no-store" })
      .then(async response => {
        const body = await response.json() as ApplicationResponse;
        if (!response.ok) throw new Error(body.error || "Could not load your application.");
        if (!cancelled) setPending(body.applications?.find(item => item.status === "pending") ?? null);
      })
      .catch(err => { if (!cancelled) { setLoadFailed(true); setError(err instanceof Error ? err.message : "Could not load your application."); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; window.clearTimeout(timer.current); };
  }, []);

  function move(next: number, mode = spotifyMode) {
    if (submitting || transitioning) return;
    setError("");
    setTransitioning(true);
    setVisible(false);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timer.current = window.setTimeout(() => {
      setStep(next);
      setSpotifyMode(mode);
      // Mount the new step while fully transparent, then fade it in.
      timer.current = window.setTimeout(() => {
        setVisible(true);
        timer.current = window.setTimeout(() => {
          setTransitioning(false);
        }, reduced ? 0 : 160);
      }, reduced ? 0 : 32);
    }, reduced ? 0 : 140);
  }

  useEffect(() => {
    if (!transitioning && step > 0) inputRef.current?.focus({ preventScroll: true });
  }, [step, transitioning]);

  const url = parseMusicLink(link);
  const progressSteps = spotifyMode ? [1, 2, 4, 5] : [1, 2, 3, 4, 5];
  const progressIndex = progressSteps.indexOf(step);
  async function lookupSpotify() {
    if (!url || lookupBusy.current) return;
    lookupBusy.current = true;
    setLookingUp(true);
    setLookupFailed(false);
    setSpotifyProfile(null);
    setName("");
    setError("");
    try {
      const response = await fetch("/api/artists/apply/spotify-profile", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.href }),
      });
      const body = await response.json();
      if (!response.ok || !body.profile?.name) throw new Error("Profile unavailable");
      setSpotifyProfile(body.profile);
      setName(body.profile.name);
    } catch {
      setLookupFailed(true);
    } finally {
      lookupBusy.current = false;
      setLookingUp(false);
    }
    move(2, true);
  }
  const validLink = Boolean(url && (!spotifyMode || isSpotifyArtistLink(url)));
  const instagramUrl = parseMusicLink(instagramLink);
  const validInstagram = !instagramLink.trim() || Boolean(instagramUrl && ["instagram.com", "www.instagram.com"].includes(instagramUrl.hostname));
  const question = step === 0 ? "Join Audioflume as an artist." : step === 1
    ? spotifyMode ? "Share your Spotify artist profile." : "Let's start with your artist name."
    : step === 2
      ? spotifyMode ? "Is this your artist profile?" : "Where can we listen to your music?"
      : step === 3 ? "Share a few samples of your music." : step === 4 ? "Share your Instagram profile." : "Anything else you'd like us to know?";
  const disabled = loading || loadFailed || submitting || transitioning || lookingUp ||
    (step === 1 && (spotifyMode ? !validLink : !name.trim())) ||
    (step === 2 && (spotifyMode ? !name.trim() : !validLink && files.length === 0)) ||
    (step === 3 && !validLink && files.length === 0) ||
    (step === 4 && !validInstagram);

  function addFiles(list: FileList | null, advance = false) {
    if (!list) return;
    const next = Array.from(list);
    if (!next.length) return;
    if (next.some(file => !file.type.startsWith("audio/"))) {
      setError("Choose audio files only.");
      return;
    }
    if (files.length + next.length > MAX_SAMPLE_FILES) {
      setError("Upload up to four tracks.");
      return;
    }
    setError("");
    setFiles(current => [...current, ...next]);
    if (advance) move(3);
  }

  async function submit() {
    if (busy.current || submitting || !name.trim() || (!validLink && !files.length)) return;
    busy.current = true;
    setSubmitting(true);
    setError("");
    const keys: string[] = [];
    let committed = false;
    let submissionUncertain = false;
    try {
      const samples: { file_name: string; audio_url: string; size_bytes: number }[] = [];
      for (const file of spotifyMode ? [] : files) {
        const data = new FormData();
        data.append("file", file);
        const response = await fetch("/api/artists/apply/samples", { method: "POST", body: data });
        const body = await response.json() as SampleUploadResponse;
        if (!response.ok || !body.upload) throw new Error(body.error || "Could not upload your track.");
        keys.push(body.upload.key);
        samples.push({ file_name: body.upload.file_name, audio_url: body.upload.url, size_bytes: body.upload.size_bytes });
      }
      const spotify = url?.hostname === "open.spotify.com";
      const instagram = url?.hostname === "www.instagram.com" || url?.hostname === "instagram.com";
      submissionUncertain = true;
      const response = await fetch("/api/artists/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          website_url: validLink && !spotify && !instagram ? url?.href : null,
          spotify_url: validLink && spotify ? url?.href : null,
          instagram_url: instagramUrl?.href || (validLink && instagram ? url?.href : null),
          application_notes: notes.trim(),
          samples,
        }),
      });
      const body = await response.json() as ApplicationResponse;
      submissionUncertain = false;
      if (!response.ok) {
        if (response.status === 409 && body.application) setPending(body.application);
        throw new Error(body.error || "Could not submit your application.");
      }
      committed = true;
      if (!body.application) throw new Error("Application submitted, but confirmation was unavailable. Refresh to check its status.");
      setPending(body.application);
    } catch (err) {
      if (!committed && !submissionUncertain && keys.length) {
        await fetch("/api/artists/apply/samples", {
          method: "DELETE", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ keys }),
        }).catch(() => {});
      }
      setError(submissionUncertain ? "Submission status is uncertain. Refresh to check before trying again." : err instanceof Error ? err.message : "Could not submit your application.");
      if (submissionUncertain || committed) setLoadFailed(true);
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  }

  if (pending) return (
    <section className={styles.applicationPanel}>
      <h1 className={styles.title}>You're on our radar.</h1>
      <p className={styles.confirmation}>We've received your application. Our team will listen to your music and be in touch after review.</p>
      <a className={styles.secondaryAction} href="/discover">Return to Audioflume</a>
    </section>
  );

  const isName = (step === 1 && !spotifyMode) || (step === 2 && spotifyMode && !spotifyProfile);
  const isLink = (step === 1 && spotifyMode) || (step === 2 && !spotifyMode);

  return (
    <form onSubmit={event => {
      event.preventDefault();
      if (disabled) return;
      if (step === TOTAL_STEPS) void submit();
      else if (spotifyMode && step === 1) void lookupSpotify();
      else if (spotifyMode && step === 2) move(4);
      else move(step + 1, step === 0 ? false : spotifyMode);
    }} noValidate>
      <section className={styles.applicationFlow}>
        <div className={styles.questionPanel} data-visible={visible}>
          <h1 className={styles.title}>{question}</h1>
          <div className={styles.applicationPanel}>
          {step > 0 && <div className={styles.questionField}>
            {step === 2 && spotifyMode && spotifyProfile && <div className={styles.spotifyPreview}>
              <a href={spotifyProfile.url} target="_blank" rel="noreferrer" className={styles.spotifyProfileLink}>
                {spotifyProfile.imageUrl && <img src={spotifyProfile.imageUrl} alt="" referrerPolicy="no-referrer" />}
                <span>{spotifyProfile.name}</span>
                <small><SpotifyIcon /> View on Spotify</small>
              </a>
            </div>}
            {step === 2 && spotifyMode && lookupFailed && <p className={styles.confirmation}>Spotify couldn’t return your profile. Enter your artist name to continue.</p>}
            {isName && <input key="name" ref={node => { inputRef.current = node; }} className={styles.fieldInput} aria-label="Artist name" placeholder="Artist name" value={name} maxLength={160} onChange={event => setName(event.target.value)} disabled={submitting || transitioning} />}
            {isLink && <div className={spotifyMode ? styles.socialLinkField : styles.musicLinkField}>
              {spotifyMode && <span className={styles.socialLinkIcon}><SpotifyIcon size={18} /></span>}
              <input key="link" ref={node => { inputRef.current = node; }} className={styles.fieldInput} type="url" aria-label={spotifyMode ? "Spotify artist link" : "Link to your music"} placeholder={spotifyMode ? "Paste your Spotify artist link" : "Paste a link or upload your music"} value={link} maxLength={500} onChange={event => setLink(event.target.value)} readOnly={spotifyMode && transitioning} disabled={submitting || (!spotifyMode && transitioning) || lookingUp} />
              {!spotifyMode && <label className={styles.musicLinkUpload} title="Upload music">
                <UploadIcon size={18} />
                <input type="file" aria-label="Upload music" accept="audio/*" multiple disabled={submitting || transitioning || files.length >= MAX_SAMPLE_FILES} onChange={event => { addFiles(event.target.files, true); event.target.value = ""; }} />
              </label>}
            </div>}
            {step === 3 && !spotifyMode && (
              <div className={styles.sampleField}>
                <label
                  className={styles.uploadArea}
                  data-dragging={dragging}
                  onDragOver={event => {
                    event.preventDefault();
                    const allowed = !submitting && !transitioning && files.length < MAX_SAMPLE_FILES && event.dataTransfer.types.includes("Files");
                    event.dataTransfer.dropEffect = allowed ? "copy" : "none";
                    setDragging(allowed);
                  }}
                  onDragLeave={event => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
                  }}
                  onDrop={event => {
                    event.preventDefault();
                    setDragging(false);
                    if (!submitting && !transitioning) addFiles(event.dataTransfer.files);
                  }}
                >
                  <input type="file" aria-label="Choose audio files" accept="audio/*" multiple disabled={submitting || transitioning || files.length >= MAX_SAMPLE_FILES} onChange={event => { addFiles(event.target.files); event.target.value = ""; }} />
                  <span>Add up to 4 files</span>
                  <small>Drag and drop or click to browse{validLink ? " · Optional" : ""}</small>
                </label>
                {files.map((file, index) => <div className={styles.sampleRow} key={file.name + index}><div className={styles.sampleName}><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v12.2a4.2 3.2 0 1 0 2 2.8V9l10-2v8.2a4.2 3.2 0 1 0 2 2.8V2L8 5Z" /></svg><span>{file.name}</span></div><button type="button" disabled={submitting || transitioning} onClick={() => setFiles(current => current.filter((_, i) => i !== index))}>Remove</button></div>)}
              </div>
            )}
            {step === 4 && <div className={styles.socialLinkField}>
              <span className={styles.socialLinkIcon}><InstagramIcon /></span>
              <input key="instagram" ref={node => { inputRef.current = node; }} className={styles.fieldInput} type="url" aria-label="Instagram profile link (optional)" placeholder="Paste your Instagram link (optional)" value={instagramLink} maxLength={500} onChange={event => setInstagramLink(event.target.value)} disabled={submitting || transitioning} />
            </div>}
            {step === 5 && <textarea ref={node => { inputRef.current = node; }} className={styles.fieldTextarea} aria-label="Additional information" placeholder="Additional information (optional)" rows={3} maxLength={2000} value={notes} onChange={event => setNotes(event.target.value)} disabled={submitting || transitioning} />}
          </div>}
          {error && <p role="alert" className={styles.applicationError}>{error}</p>}
          <button type="submit" className={styles.continueButton} disabled={disabled}>{submitting ? "Submitting..." : lookingUp ? "Finding your profile..." : step === TOTAL_STEPS ? "Submit application" : step === 0 ? "Begin application" : spotifyMode && step === 2 && spotifyProfile ? "Yes, this is me" : "Continue"}</button>
          {step === 0 && <button type="button" className={styles.spotifyAction} disabled={loading || loadFailed || transitioning} onClick={() => { setLink(""); setName(""); setSpotifyProfile(null); setLookupFailed(false); move(1, true); }}><SpotifyIcon />Apply with Spotify</button>}
          {step > 0 && <>
            <div className={styles.progressTrack} role="group" aria-label={`Step ${progressIndex + 1} of ${progressSteps.length}`}>
              {progressSteps.map(item => <span key={item} aria-hidden="true" data-current={item === step} />)}
            </div>
            <button type="button" className={styles.backAction} disabled={submitting || transitioning || lookingUp} onClick={() => move(spotifyMode && step === 4 ? 2 : step - 1)}>Back</button>
          </>}
          </div>
        </div>
      </section>
    </form>
  );
}
