"use client";

import { useState } from "react";

type AccountName = {
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
};

export function accountInitials(user?: AccountName | null) {
  if (!user) return "";
  const words = user.fullName?.trim().split(/\s+/).filter(Boolean) ?? [];
  const first = user.firstName?.trim() || words[0] || "";
  const last = user.lastName?.trim() || (words.length > 1 ? words[words.length - 1] : "");
  return (Array.from(first)[0] ?? "").concat(Array.from(last)[0] ?? "").toUpperCase();
}

type AvatarProps = {
  className: string;
  image?: string | null;
  fallback?: string | null;
  initials?: string;
};

function AvatarImage({ className, image, fallback, initials }: AvatarProps) {
  const candidates = [...new Set([image?.trim(), fallback?.trim()].filter((url): url is string => Boolean(url)))];
  const [failed, setFailed] = useState(0);
  const src = candidates[failed];

  return (
    <span className={className} aria-hidden="true" style={{ display: "grid", placeItems: "center", overflow: "hidden", backgroundColor: src ? "transparent" : "#b8b8b8", color: "#fff" }}>
      {src ? <img key={src} src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={() => setFailed(value => value + 1)} /> : initials}
    </span>
  );
}

export default function AccountAvatar(props: AvatarProps) {
  return <AvatarImage key={JSON.stringify([props.image, props.fallback])} {...props} />;
}
