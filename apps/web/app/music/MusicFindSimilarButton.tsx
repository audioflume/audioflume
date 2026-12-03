"use client";

import WaveformIcon from "@/components/icons/WaveformIcon";

export default function MusicFindSimilarButton({
  open,
  onClick,
}: {
  open: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="audioflume-music-page-searchbar-song"
      aria-label="Find Similar"
      aria-expanded={open}
      onClick={onClick}
    >
      <WaveformIcon size={16} animateOnHover />
      <span>Find Similar</span>
    </button>
  );
}
