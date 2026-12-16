import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest, type NextFetchEvent } from "next/server";
import { refreshSupabaseAccountSession } from "@/lib/auth/refreshSupabaseAccountSession";
import { shouldRefreshAccountSession } from "@/lib/auth/shouldRefreshAccountSession";
import { selectAccountAuthProvider } from "@/lib/auth/selectAccountAuthProvider";
import { isMigratedAccountPage } from "@/lib/auth/isMigratedAccountPage";

const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/artists/claim(.*)",
  "/artists/apply",
  "/artists/earnings",
  "/artists/licensing",
  "/pricing",
  "/terms",
  "/privacy",
  "/music",
  "/layers",
  "/sound-fx",
  "/discover",
  "/discover/explore",
  "/curated-playlists(.*)",
  "/community-playlists(.*)",
]);

const RESERVED_ARTIST_ROUTES = new Set([
  "apply",
  "claim",
  "dashboard",
  "earnings",
  "licensing",
]);

function isPublicArtistContentRoute(pathname: string) {
  const segments = pathname.split("/").filter(Boolean);

  if (segments[0] !== "artists" || !segments[1]) return false;
  if (RESERVED_ARTIST_ROUTES.has(segments[1])) return false;

  if (segments.length === 2) return true;

  return (
    segments.length === 4 &&
    segments[2] === "albums" &&
    Boolean(segments[3])
  );
}

function isPublicPlaylistDetailRoute(pathname: string) {
  const segments = pathname.split("/").filter(Boolean);
  return segments.length === 2 && segments[0] === "playlists";
}

const DESKTOP_API_ALLOWED_ORIGINS = new Set([
  "http://localhost:1420",
  "http://127.0.0.1:1420",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "tauri://localhost",
  "http://tauri.localhost",
]);

function getCorsOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");

  if (origin && DESKTOP_API_ALLOWED_ORIGINS.has(origin)) {
    return origin;
  }

  return "http://localhost:1420";
}

function applyDesktopCorsHeaders(response: NextResponse, request: NextRequest) {
  response.headers.set("Access-Control-Allow-Origin", getCorsOrigin(request));
  response.headers.set("Access-Control-Allow-Credentials", "true");
  response.headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
  response.headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Audioflume-Desktop-Dev-Key, X-Filmwave-Desktop-Dev-Key",
  );
  response.headers.set("Vary", "Origin");

  return response;
}

const clerkRequestMiddleware = clerkMiddleware(async (auth, request) => {
  if (
    request.nextUrl.pathname === "/playlists" &&
    request.nextUrl.searchParams.get("tab") === "community-playlists"
  ) {
    return NextResponse.redirect(new URL("/playlists/community", request.url));
  }

  if (request.nextUrl.pathname.startsWith("/api/desktop")) {
    if (request.method === "OPTIONS") {
      return applyDesktopCorsHeaders(
        new NextResponse(null, { status: 204 }),
        request,
      );
    }

    return applyDesktopCorsHeaders(NextResponse.next(), request);
  }

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  const pathname = request.nextUrl.pathname;
  const isPublicContentRoute =
    isPublicArtistContentRoute(pathname) ||
    isPublicPlaylistDetailRoute(pathname);

  if (!isPublicRoute(request) && !isPublicContentRoute) {
    await auth.protect();
  }
});

export default function middleware(
  request: NextRequest,
  event: NextFetchEvent,
) {
  if (selectAccountAuthProvider(process.env.AUDIOFLUME_ACCOUNT_AUTH_PROVIDER) !== "supabase") {
    return clerkRequestMiddleware(request, event);
  }

  const pathname = request.nextUrl.pathname;

  // Desktop remains on its existing Clerk identity and desktop CORS rules.
  if (pathname.startsWith("/api/desktop")) {
    return clerkRequestMiddleware(request, event);
  }

  if (pathname === "/playlists" && request.nextUrl.searchParams.get("tab") === "community-playlists") {
    return NextResponse.redirect(new URL("/playlists/community", request.url));
  }

  // Browser login and OAuth callback do not depend on a Clerk session.
  if (
    pathname === "/sign-in" || pathname.startsWith("/sign-in/") ||
    pathname === "/sign-up" || pathname.startsWith("/sign-up/") ||
    pathname === "/auth/supabase/callback"
  ) {
    return NextResponse.next();
  }

  // All website API requests share the Supabase cookie refresh. Individual
  // API handlers retain their own authorization and permission checks.
  if (pathname.startsWith("/api/")) {
    return refreshSupabaseAccountSession(request);
  }

  if (pathname === "/artists/claim" || pathname === "/artists/apply") {
    return refreshSupabaseAccountSession(request);
  }

  if (
    isPublicRoute(request) ||
    isPublicArtistContentRoute(pathname) ||
    isPublicPlaylistDetailRoute(pathname)
  ) {
    return NextResponse.next();
  }

  // Never fall back to Clerk for a website page in Supabase mode.
  return refreshSupabaseAccountSession(request, { requireVerifiedUser: true });
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
