import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeftIcon, CodeXmlIcon, SettingsIcon } from "lucide-react";
import { Logo } from "./Logo";

interface AuthLayoutProps {
  mode: "login" | "signup";
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AuthLayout({ mode, title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="grid min-h-screen w-full bg-canvas lg:grid-cols-2">
      {/* Left Dark Navy Showcase Panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy p-10 text-white lg:flex">
        {/* Subtle grid background */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />

        <div className="relative z-10">
          <Link to="/" className="inline-flex items-center gap-2 text-white">
            <Logo inverted asLink={false} />
          </Link>

          <h2 className="mt-14 text-5xl font-bold leading-[1.08] tracking-tight">
            {mode === "login" ? (
              <>
                Welcome back,
                <br />
                <span className="text-brand">builder.</span>
              </>
            ) : (
              <>
                Start building,
                <br />
                <span className="text-brand">for real.</span>
              </>
            )}
          </h2>

          <p className="mt-5 max-w-md text-base leading-relaxed text-white/70">
            {mode === "login"
              ? "Continue learning. Put your skills into practice — your streak and Arena rank are waiting."
              : "Master the MERN stack through guided projects, debugging challenges, and live mentorship."}
          </p>
        </div>

        {/* Code card preview */}
        <div className="relative z-10 my-8 max-w-lg">
          <div className="absolute -right-4 -top-4 z-20 flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-navy-soft shadow-lg">
            <CodeXmlIcon className="h-5 w-5 text-brand" />
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0A1024]/95 shadow-2xl">
            <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
              <span className="h-3 w-3 rounded-full bg-red-400/90" />
              <span className="h-3 w-3 rounded-full bg-amber-400/90" />
              <span className="h-3 w-3 rounded-full bg-emerald-400/90" />
              <span className="ml-3 font-mono text-xs text-white/50">
                {mode === "login" ? "session.ts" : "welcome.ts"}
              </span>
            </div>

            <pre className="overflow-x-auto p-5 font-mono text-xs leading-6 text-slate-300">
              <code>
                <span className="text-violet-400">const</span> builder ={" "}
                <span className="text-violet-400">await</span> devcraft.
                <span className="text-sky-400">{mode === "login" ? "login" : "signup"}</span>(you);
                {"\n\n"}
                builder.<span className="text-sky-400">{mode === "login" ? "resume" : "start"}</span>({"{"}
                {"\n"}
                {"  "}track: <span className="text-emerald-400">'MERN Fundamentals'</span>,
                {"\n"}
                {"  "}lesson: <span className="text-amber-300">{mode === "login" ? "4" : "1"}</span>,
                {"\n"}
                {"  "}streak: <span className="text-emerald-400">{mode === "login" ? "'5 days'" : "'Day 1'"}</span>
                {"\n"}
                {"}"});
                {"\n"}
                <span className="text-slate-500">// ready when you are</span>
              </code>
            </pre>
          </div>

          <div className="absolute -bottom-4 -left-4 z-20 flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-navy-soft shadow-lg">
            <SettingsIcon className="h-5 w-5 text-sky-400" />
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-white/60">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          1,284 builders debugging in the Arena right now
        </div>
      </div>

      {/* Right Light Form Panel */}
      <div className="relative flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-20">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(15,23,42,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.04) 1px, transparent 1px)",
            backgroundSize: "36px 36px",
          }}
        />

        <div className="relative z-10 mx-auto w-full max-w-md">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-ink"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            Back to DevCraft
          </Link>

          <h1 className="mt-6 text-3xl font-bold tracking-tight text-ink">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-muted">{subtitle}</p>

          <div className="mt-7">{children}</div>
        </div>
      </div>
    </div>
  );
}
