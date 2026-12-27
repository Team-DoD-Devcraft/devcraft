import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircleIcon, Loader2Icon } from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import { authenticated, resolvePostAuthRedirect, restore, safeRedirect } from "../../../utils/centralSession";
import { getStoredUser, primaryUserRole, resolveUserRoles } from "../../../utils/auth";

export function AuthCallback() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const errorParam = searchParams.get("error");
  const destination = safeRedirect(searchParams.get("redirect"));
  const [error, setError] = useState<string | null>(
    errorParam ? decodeURIComponent(errorParam) : null
  );

  useEffect(() => {
    if (errorParam) return;
    let active = true;

    restore()
      .then(() => {
        if (!active) return;
        if (authenticated()) {
          const roles = resolveUserRoles(getStoredUser());
          navigate(resolvePostAuthRedirect(destination, primaryUserRole(roles), roles), { replace: true });
        } else {
          setError("Could not complete sign-in session. Please try logging in again.");
        }
      })
      .catch(() => {
        if (active) {
          setError("Authentication callback failed. Please try logging in again.");
        }
      });

    return () => {
      active = false;
    };
  }, [destination, errorParam, navigate]);

  return (
    <AuthLayout
      mode="login"
      title={error ? "Sign-in failed" : "Completing sign-in"}
      subtitle={
        error
          ? "We couldn't finish authenticating your account."
          : "Verifying your session with DevCraft..."
      }
    >
      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
          <AlertCircleIcon className="mx-auto h-10 w-10 text-rose-500" />
          <p className="mt-3 text-sm font-medium text-rose-800">{error}</p>
          <div className="mt-5 flex justify-center gap-2">
            <Link
              to={`/login?redirect=${encodeURIComponent(destination)}`}
              className="rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              Back to Login
            </Link>
            <Link
              to="/"
              className="rounded-xl border border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
            >
              Home
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-line bg-white p-10 text-center">
          <Loader2Icon className="h-8 w-8 animate-spin text-brand" />
          <p className="mt-3 text-sm text-muted">Signing you in...</p>
        </div>
      )}
    </AuthLayout>
  );
}
