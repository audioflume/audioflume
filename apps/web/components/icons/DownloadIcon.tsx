type DownloadIconProps = {
  className?: string;
  size?: number;
  strokeWidth?: number;
  strokeColor?: string;
};

export default function DownloadIcon({
  className,
  size = 16,
  strokeWidth = 2.2,
  strokeColor = "currentColor",
}: DownloadIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M12 4V15"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />

      <path
        d="M7.25 10.25L12 15L16.75 10.25"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <path
        d="M4.5 20H19.5"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}
