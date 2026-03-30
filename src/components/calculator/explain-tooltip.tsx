"use client";

import { Info } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function ExplainTooltip({
  label,
  formula,
  detail,
}: {
  label: string;
  formula?: string;
  detail?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        type="button"
        className="text-muted-foreground hover:text-foreground inline-flex shrink-0"
        aria-label={`About ${label}`}
      >
        <Info className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent className="max-w-xs text-left text-xs leading-relaxed">
        <p className="font-medium">{label}</p>
        {formula ? (
          <p className="text-muted-foreground mt-1 font-mono text-[11px]">
            {formula}
          </p>
        ) : null}
        {detail ? <p className="mt-2 text-muted-foreground">{detail}</p> : null}
      </TooltipContent>
    </Tooltip>
  );
}
