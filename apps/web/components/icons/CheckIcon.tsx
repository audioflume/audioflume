type CheckIconProps = {
  size?: number;
  className?: string;
  strokeWidth?: number;
  strokeLinecap?: "butt" | "round" | "square";
};

export default function CheckIcon({
  size = 13,
  className,
  strokeWidth = 2.6,
  strokeLinecap = "round",
}: CheckIconProps) {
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
        d="M5 12.5L9.5 17L19 7"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap={strokeLinecap}
        strokeLinejoin="round"
      />
    </svg>
  );
}
