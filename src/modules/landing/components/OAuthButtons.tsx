import React, { useState } from "react";
import { GithubIcon, Loader2Icon } from "lucide-react";

type OAuthProvider = "google" | "github";

interface OAuthButtonsProps {
  mode: "login" | "signup";
  redirectTo: string;
  onError: (message: string) => void;
}

export function OAuthButtons({ mode, redirectTo, onError }: OAuthButtonsProps) {
  const [loadingProvider, setLoadingProvider] = useState<OAuthProvider | null>(null);

  const labelSuffix = mode === "signup" ? " as Student" : "";

  const handleOAuth = async (provider: OAuthProvider) => {
    const providerLabel = provider === "google" ? "Google" : "GitHub";
    const envKey = provider === "google" ? "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET" : "GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET";
    setLoadingProvider(provider);
    onError("");

    const oauthUrl = `/api/auth/oauth/${provider}?redirect=${encodeURIComponent(redirectTo)}`;

    try {
      const res = await fetch(`/api/auth/oauth/providers`, {
        method: "GET",
        credentials: "same-origin",
        headers: { "X-DevCraft-Request": "1" },
      });

      if (!res.ok) {
        onError(
          `${providerLabel} sign-in is unavailable because the Central Auth server (${window.location.origin}/api/auth → port 5006) is not running or returned HTTP ${res.status}.`
        );
        setLoadingProvider(null);
        return;
      }

      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        onError(
          `${providerLabel} sign-in is unavailable because Central Auth did not respond with provider status.`
        );
        setLoadingProvider(null);
        return;
      }

      const data = (await res.json()) as {
        google?: boolean;
        github?: boolean;
        urls?: Partial<Record<OAuthProvider, string>>;
      };

      if (!data[provider]) {
        onError(
          `${providerLabel} sign-in is not configured on Central Auth yet. Add ${envKey} to the Central Auth server .env.`
        );
        setLoadingProvider(null);
        return;
      }

      const target = data.urls?.[provider] || oauthUrl;
      window.location.assign(target);
    } catch {
      onError(
        `Could not reach the Central Auth server (port 5006) to start ${providerLabel} sign-in. Start Central Auth with ${envKey} configured, or sign in with email.`
      );
      setLoadingProvider(null);
    }
  };

  return (
    <div className="space-y-2.5">
      <button
        type="button"
        disabled={loadingProvider !== null}
        onClick={() => void handleOAuth("google")}
        className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-white px-4 py-3 text-sm font-semibold text-ink shadow-sm transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loadingProvider === "google" ? (
          <Loader2Icon className="h-4 w-4 animate-spin text-brand" />
        ) : (
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.14H1.03v3.14C3.04 21.14 7.21 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.03 14.01A7.2 7.2 0 0 1 4.65 12c0-.7.13-1.38.38-2.01V6.85H1.03A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.03 5.15l4-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.85c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.86 1.03 6.85l4 3.14c.98-2.95 3.73-5.14 6.97-5.14Z"
            />
          </svg>
        )}
        Continue with Google{labelSuffix}
      </button>

      <button
        type="button"
        disabled={loadingProvider !== null}
        onClick={() => void handleOAuth("github")}
        className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-white px-4 py-3 text-sm font-semibold text-ink shadow-sm transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loadingProvider === "github" ? (
          <Loader2Icon className="h-4 w-4 animate-spin text-brand" />
        ) : (
          <GithubIcon className="h-4 w-4" />
        )}
        Continue with GitHub{labelSuffix}
      </button>
    </div>
  );
}
