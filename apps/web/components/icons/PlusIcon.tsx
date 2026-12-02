type PlusIconProps = {
  size?: number;
  strokeWidth?: number;
  variant?: "default" | "creation";
};

export default function PlusIcon({ size = 13, variant = "default", strokeWidth = 2.2 }: PlusIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      {variant === "creation" ? (
        <path d="M12 6v12M6 12h12" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
      ) : <>
      <path
        d="M12 5V19"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M5 12H19"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      </>}
    </svg>
  );
}
