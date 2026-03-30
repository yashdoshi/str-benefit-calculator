import Link from "next/link";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function HomePage() {
  return (
    <div className="from-background via-background to-muted/30 relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/5 via-transparent to-transparent" />
      <div className="relative mx-auto max-w-5xl px-4 py-20 md:py-28">
        <p className="text-muted-foreground mb-3 text-sm font-medium tracking-wide uppercase">
          Short-term rental · Cost segregation
        </p>
        <h1 className="text-foreground text-4xl font-semibold tracking-tight text-balance md:text-5xl">
          Model how accelerated depreciation might affect your tax picture
        </h1>
        <p className="text-muted-foreground mt-6 max-w-2xl text-lg leading-relaxed text-pretty">
          STR Benefit Lab is a scenario planner—not a tax filing tool. Enter your property
          and income assumptions, compare a baseline to a cost-seg-style allocation, and
          explore reinvestment and cash-on-cash illustrations with full transparency into
          methodology.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/calculator"
            className={cn(buttonVariants({ size: "lg" }))}
          >
            Open calculator
          </Link>
          <Link
            href="/calculator"
            className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
          >
            Try sample defaults
          </Link>
        </div>

        <div className="mt-20 grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Explainable outputs</CardTitle>
              <CardDescription>
                Tooltips and methodology notes tie numbers back to inputs and simplifying
                assumptions.
              </CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Scenario persistence</CardTitle>
              <CardDescription>
                Save versions when Postgres is configured—clone scenarios and keep an audit
                trail of recalculations.
              </CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pluggable estimates</CardTitle>
              <CardDescription>
                Address-based suggestions use a mock service today; swap in a property API
                without rewriting the UI.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>

        <Card className="mt-12 border-dashed">
          <CardHeader>
            <CardTitle className="text-base">Important</CardTitle>
            <CardDescription className="text-foreground/90 leading-relaxed">
              Federal and state tax systems include passive activity rules, at-risk limits,
              material participation tests, bonus depreciation phase-downs, and
              state-specific conformity. This app uses a deliberately simple marginal-rate
              shell so you can stress-test directionally—not replace a CPA engagement.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/calculator"
              className={cn(buttonVariants({ variant: "secondary" }))}
            >
              Start a scenario
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
