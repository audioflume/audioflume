export function requireSongActionAccount(isLoaded: boolean, userId: string | null | undefined): boolean {
  if (!isLoaded) return false;
  if (userId) return true;

  const link = document.createElement("a");
  link.href = "/sign-in?redirect_url=" + encodeURIComponent(window.location.pathname + window.location.search);
  document.body.appendChild(link);
  link.click();
  link.remove();
  return false;
}
