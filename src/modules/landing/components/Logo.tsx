import React from "react";
import { CodeXmlIcon } from "lucide-react";

type LogoProps = {inverted?: boolean;};

export function Logo({ inverted = false }: LogoProps) {
  return (
    <a href="#" className="flex items-center gap-2" aria-label="DevCraft home">
      <CodeXmlIcon className="h-6 w-6 text-brand" strokeWidth={2.25} />
      <span
        className={`text-lg font-semibold tracking-tight ${
        inverted ? "text-white" : "text-ink"}`
        }>
        
        DevCraft
      </span>
    </a>);

}