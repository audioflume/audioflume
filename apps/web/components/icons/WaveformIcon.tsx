import styles from "../playlists/CardPlayingWaveform.module.css";

type WaveformIconProps = {
  size?: number;
  animateOnHover?: boolean;
};

export default function WaveformIcon({ size = 14, animateOnHover = false }: WaveformIconProps) {
  return (
    <svg
      className={animateOnHover ? styles.hoverWaveform : undefined}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 14V10"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="butt"
      />
      <path
        d="M8 17V7"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="butt"
      />
      <path
        d="M12 20V4"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="butt"
      />
      <path
        d="M16 16V8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="butt"
      />
      <path
        d="M20 14V10"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="butt"
      />
    </svg>
  );
}
