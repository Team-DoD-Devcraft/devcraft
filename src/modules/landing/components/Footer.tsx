import React from "react";
import { GithubIcon, YoutubeIcon, LinkedinIcon, HeartIcon } from "lucide-react";
import { Logo } from "./Logo";
import { Reveal } from "./Reveal";
import { footerLinks } from "../data/landing";

const socials = [
{ icon: GithubIcon, label: "GitHub" },
{ icon: YoutubeIcon, label: "YouTube" },
{ icon: LinkedinIcon, label: "LinkedIn" }];


export function Footer() {
  return (
    <footer className="bg-navy text-white">
      <Reveal className="mx-auto max-w-6xl px-6 pt-14 pb-8">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-xs">
            <Logo inverted />
            <p className="mt-4 text-sm leading-relaxed text-white/60">
              A guided MERN stack learning platform for developers, built by a community.
            </p>
          </div>
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-8 gap-y-3">
              {footerLinks.map((link) =>
              <li key={link.label}>
                  <a
                  href={link.href}
                  className="group relative text-sm text-white/70 transition-colors duration-150 hover:text-white">
                  
                    {link.label}
                    <span className="absolute inset-x-0 -bottom-1 h-px origin-left scale-x-0 bg-brand transition-transform duration-200 group-hover:scale-x-100" />
                  </a>
                </li>
              )}
            </ul>
          </nav>
          <div className="flex gap-2">
            {socials.map(({ icon: Icon, label }) =>
            <a
              key={label}
              href="#"
              aria-label={label}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-white/70 transition-[background-color,border-color,color,transform] duration-150 hover:-translate-y-0.5 hover:border-brand hover:bg-brand hover:text-white active:scale-95">
              
                <Icon className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-2 border-t border-white/10 pt-6 text-xs text-white/50 sm:flex-row sm:justify-between">
          <p>© 2026 DevCraft. All rights reserved.</p>
          <p className="flex items-center gap-1">
            Made with <HeartIcon className="h-3 w-3 text-brand" aria-label="love" /> by Team DoD
          </p>
        </div>
      </Reveal>
    </footer>);

}