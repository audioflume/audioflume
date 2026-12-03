type ChevronDownIconProps = {
  size?: number;
  strokeWidth?: number;
  className?: string;
};

export default function ChevronDownIcon({
  size = 15,
  strokeWidth = 2,
  className,
}: ChevronDownIconProps) {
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
        d="M6 9L12 15L18 9"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
