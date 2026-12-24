import React from "react";
import { CodeXmlIcon } from "lucide-react";

type LogoProps = { inverted?: boolean; asLink?: boolean };

export function Logo({ inverted = false, asLink = true }: LogoProps) {
  const content = (
    <>
      <CodeXmlIcon className="h-6 w-6 text-brand" strokeWidth={2.25} />
      <span
        className={`text-lg font-semibold tracking-tight ${
          inverted ? "text-white" : "text-ink"
        }`}
      >
        DevCraft
      </span>
    </>
  );

  if (!asLink) {
    return (
      <span className="flex items-center gap-2" aria-label="DevCraft home">
        {content}
      </span>
    );
  }

  return (
    <a href="#" className="flex items-center gap-2" aria-label="DevCraft home">
      {content}
    </a>
  );
}