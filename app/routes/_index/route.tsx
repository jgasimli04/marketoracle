import type { LoaderFunctionArgs } from "react-router";
import { redirect, Form, useLoaderData } from "react-router";

import { login } from "../../shopify.server";
import { Lockup, OrakenMark } from "~/components/brand";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { showForm: Boolean(login) };
};

const OFFERINGS = [
  {
    title: "Market Analyze Outlook",
    body: "Read the market before you stock it.",
    points: [
      "Price range, suggested entry price and a 7-day forecast for any product.",
      "Who sells, how concentrated the market is and how many reviews you need to compete.",
      "Demand, news sentiment and tariff alerts combined into one call: enter, wait or avoid.",
    ],
  },
  {
    title: "Agentic Fit",
    body: "Get found by AI agents, and put them to work.",
    points: [
      "Agent readiness: whether AI shopping agents can find, understand and recommend your products.",
      "A ranked fix list for descriptions, barcodes, categories, alt text, FAQs and policies.",
      "Automation fit: which of support, catalog, merchandising and order work suits an AI agent.",
    ],
  },
];

export default function App() {
  const { showForm } = useLoaderData<typeof loader>();

  return (
    <div className="hero-surface relative min-h-screen overflow-hidden bg-fixed">
      {/* Brand pattern edge strip (spec §12) */}
      <div className="bg-pattern absolute inset-y-0 right-0 hidden w-12 opacity-50 md:block" aria-hidden />

      <main className="relative mx-auto grid max-w-[1200px] gap-12 px-4 pt-4 pb-12 sm:px-6 sm:pt-8 sm:pb-16">
        <header>
          <Lockup />
        </header>

        <section className="grid min-h-[60vh] items-center gap-12 md:grid-cols-[1.3fr_1fr]">
          <div className="grid max-w-[640px] justify-items-start gap-6">
            <Badge variant="signal">For Shopify merchants</Badge>
            <h1 className="text-[40px] leading-11 font-extrabold tracking-[-0.02em] text-balance sm:text-[56px] sm:leading-[60px]">
              Read the market before you stock it.
            </h1>
            <p className="text-lg text-muted-foreground">
              Oraken does two things for your store. Market Analyze Outlook checks prices, sellers, demand and the
              news for any product. Agentic Fit shows how ready your catalog is for AI shopping agents, and where
              agents can take work off your hands.
            </p>

            {showForm && (
              <Form
                method="post"
                action="/auth/login"
                className="flex w-full max-w-[520px] flex-col gap-3 sm:flex-row sm:items-end"
              >
                <div className="grid flex-1 gap-2">
                  <Label htmlFor="shop">Shop domain</Label>
                  <Input id="shop" type="text" name="shop" placeholder="my-shop.myshopify.com" autoComplete="on" />
                </div>
                <Button type="submit" size="lg">
                  Log in
                </Button>
              </Form>
            )}
          </div>

          <div
            className="hidden aspect-square place-items-center rounded-full bg-[radial-gradient(closest-side,rgba(51,81,255,0.35),transparent)] text-white md:grid"
            aria-hidden
          >
            <OrakenMark size={320} animated />
          </div>
        </section>

        <ul className="grid gap-4 md:grid-cols-2">
          {OFFERINGS.map((f) => (
            <li key={f.title}>
              <Card className="h-full gap-3 bg-card/80 backdrop-blur">
                <CardHeader>
                  <CardTitle className="text-xl tracking-[-0.01em]">
                    <h2>{f.title}</h2>
                  </CardTitle>
                  <CardDescription className="text-base">{f.body}</CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="grid list-disc gap-2 pl-5 text-sm text-muted-foreground">
                    {f.points.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
