import { useParams } from "react-router-dom";
import { getSlugFromLocation } from "@/lib/appUrl";

/**
 * Returns a builder that prefixes any /app/... path with the current
 * cooperative slug taken from the URL params (or the location as fallback).
 *
 * Usage:
 *   const appPath = useAppPath();
 *   navigate(appPath("/producoes"));      // -> /cooafeto/app/producoes
 *   navigate(appPath());                  // -> /cooafeto/app
 */
export function useAppPath() {
  const { orgSlug } = useParams<{ orgSlug?: string }>();
  const slug = orgSlug ?? getSlugFromLocation() ?? "";

  return (suffix = "") => {
    const tail = suffix
      ? suffix.startsWith("/")
        ? suffix
        : `/${suffix}`
      : "";
    return `/${slug}/app${tail}`;
  };
}

export function useOrgSlug(): string | null {
  const { orgSlug } = useParams<{ orgSlug?: string }>();
  return orgSlug ?? getSlugFromLocation();
}
