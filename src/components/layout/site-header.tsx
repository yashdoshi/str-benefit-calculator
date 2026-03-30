import Link from "next/link";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";

export function SiteHeader() {
  return (
    <header className="border-border bg-background/80 supports-backdrop-filter:bg-background/60 sticky top-0 z-50 border-b backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4">
        <Link href="/" className="text-foreground font-semibold tracking-tight">
          STR Benefit Lab
        </Link>
        <nav className="flex items-center gap-2">
          <Link
            href="/calculator"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
          >
            Calculator
          </Link>
        </nav>
      </div>
    </header>
  );
}
