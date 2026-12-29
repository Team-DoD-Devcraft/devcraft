import React from "react";
import { Link } from "react-router-dom";
import { ShieldAlertIcon } from "lucide-react";

export function MentorProfileSetup() {
  return (
    <div className="min-h-screen bg-canvas px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl rounded-2xl border border-line bg-white p-6 shadow-card sm:p-8 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 border border-amber-200">
            <ShieldAlertIcon className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              Mentor profile setup temporarily unavailable
            </h1>
            <p className="mt-1 text-sm text-muted">
              Profile setup is disabled while the Mentorship backend completes Central Auth bearer token verification and authenticated subject-to-mentor-profile ownership binding.
            </p>
          </div>
        </div>
        <p className="text-sm text-ink">
          No profile data is read from or sent to unverified mentorship endpoints. Your Central Auth mentor account remains active.
        </p>
        <Link
          to="/mentor"
          className="inline-flex items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover"
        >
          Return to Mentor account
        </Link>
      </div>
    </div>
  );
}
