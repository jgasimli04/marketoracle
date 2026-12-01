/**
 * Listing kit: ad hooks, buyer questions and content angles from a report, each
 * copyable, plus a full listing brief and "Use in product", which writes the
 * buyer questions into a Shopify draft product as an FAQ.
 */
import { useEffect, useId, useState } from "react";
import { useFetcher } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { ExternalLink, Loader2, PackagePlus, Plus, Search } from "lucide-react";
import type { ComprehensiveAnalysis } from "~/services/analyze.server";
import type { ListingResult } from "~/routes/app.listing";
import { listingBrief, listingKit } from "~/lib/listing";
import { cn } from "~/lib/utils";
import { Button } from "~/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { Caption, Section } from "./Results";
import { CopyButton } from "./ReportActions";
import { useReadOnly } from "./reportView";

type Analysis = ComprehensiveAnalysis;
type Niche = Analysis["nicheAnalysis"];

const MAX_ITEMS = 6;

export function ListingKitSection({ niche, report }: { niche: Niche; report?: Analysis }) {
  const readOnly = useReadOnly();
  const kit = listingKit(niche);
  const groups = [
    { title: "Ad hooks", hint: "Openers for ads and social posts", items: kit.adHooks.slice(0, MAX_ITEMS) },
    { title: "Buyer questions", hint: "Answer these in your listing", items: kit.buyerQuestions.slice(0, MAX_ITEMS) },
    { title: "Content angles", hint: "Topics for posts, videos and collections", items: kit.contentAngles.slice(0, MAX_ITEMS) },
  ].filter((g) => g.items.length > 0);
  if (groups.length === 0) return null;

  return (
    <Section
      title="Listing kit"
      className="lg:col-span-12"
      action={
        <div className="flex flex-wrap justify-end gap-2">
          <CopyButton text={() => listingBrief(niche, report)} label="Copy all as a listing brief" size="sm" variant="outline">
            Copy all as listing brief
          </CopyButton>
          {!readOnly && kit.buyerQuestions.length > 0 && (
            <UseInProduct keyword={niche.meta.keyword} questions={kit.buyerQuestions.slice(0, 10)} />
          )}
        </div>
      }
    >
      <div className={cn("grid gap-6", groups.length > 1 && "md:grid-cols-2", groups.length > 2 && "lg:grid-cols-3")}>
        {groups.map((g) => (
          <div key={g.title} className="grid content-start gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="grid gap-0.5">
                <h3 className="text-sm font-semibold">{g.title}</h3>
                <Caption>{g.hint}</Caption>
              </div>
              <CopyButton text={g.items.join("\n")} label={`Copy all ${g.title.toLowerCase()}`} size="xs">
                Copy all
              </CopyButton>
            </div>
            <ul className="grid divide-y rounded-md border">
              {g.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2 py-2 pr-1.5 pl-3 text-sm">
                  <span className="min-w-0 flex-1 pt-0.5">{item}</span>
                  <CopyButton text={item} label={`Copy “${item}”`} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Section>
  );
}

// ================================================
// USE IN PRODUCT
// ================================================

type Target = "description" | "metafield";

function UseInProduct({ keyword, questions }: { keyword: string; questions: string[] }) {
  const shopify = useAppBridge();
  const fetcher = useFetcher<ListingResult>();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<Target>("description");
  const name = useId();
  const busy = fetcher.state !== "idle";
  const result = fetcher.state === "idle" ? fetcher.data : undefined;

  useEffect(() => {
    if (!result) return;
    if (result.ok) {
      shopify.toast.show(result.created ? `Draft “${result.title}” created with an FAQ` : `FAQ added to “${result.title}”`);
    } else {
      shopify.toast.show(result.message, { isError: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const send = (productId: string) =>
    fetcher.submit(
      { productId, target, keyword, questions: JSON.stringify(questions) },
      { method: "post", action: "/app/listing" },
    );

  const pickDraft = async () => {
    const picked = await shopify.resourcePicker({
      type: "product",
      action: "select",
      multiple: false,
      filter: { query: "status:draft", variants: false, archived: false },
    });
    const id = picked?.[0]?.id;
    if (id) send(id);
  };

  const productUrl = result?.ok ? `shopify://admin/products/${result.productId.split("/").pop()}` : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" size="sm">
          <PackagePlus />
          Use in product
        </Button>
      </PopoverTrigger>
      <PopoverContent className="grid w-[360px] gap-4">
        <div className="grid gap-1">
          <h3 className="text-sm font-semibold">Add buyer questions to a product</h3>
          <p className="text-sm text-muted-foreground">
            Adds {questions.length} question{questions.length === 1 ? "" : "s"} as an FAQ, with blank answers for you to
            write. Only draft products are changed, so nothing goes live.
          </p>
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-xs font-medium text-muted-foreground">Write the FAQ to</legend>
          {(
            [
              ["description", "Product description", "Appended to the description. Writing again replaces it."],
              ["metafield", "FAQ metafield", "market_oracle.faq, for a theme block to display"],
            ] as const
          ).map(([value, label, hint]) => (
            <div
              key={value}
              className={cn(
                "relative flex items-start gap-3 rounded-md border px-3 py-2.5 text-sm transition-colors",
                target === value ? "border-ring bg-secondary" : "hover:bg-accent",
              )}
            >
              <input
                id={`${name}-${value}`}
                type="radio"
                name={name}
                value={value}
                checked={target === value}
                onChange={() => setTarget(value)}
                aria-describedby={`${name}-${value}-hint`}
                className="mt-0.5 accent-primary"
              />
              <span className="grid gap-0.5">
                {/* The label's ::after covers the whole card, so the card is the click target. */}
                <label htmlFor={`${name}-${value}`} className="cursor-pointer font-medium after:absolute after:inset-0">
                  {label}
                </label>
                <span id={`${name}-${value}-hint`} className="text-xs text-muted-foreground">
                  {hint}
                </span>
              </span>
            </div>
          ))}
        </fieldset>

        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={busy} onClick={() => send("")}>
            {busy ? <Loader2 className="animate-spin" /> : <Plus />}
            New draft product
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={pickDraft}>
            <Search />
            Choose a draft…
          </Button>
        </div>

        {result && (
          <p role="status" className={cn("text-sm", result.ok ? "text-muted-foreground" : "text-destructive")}>
            {result.ok ? (
              <>
                {result.created ? "Created" : "Updated"} <strong className="font-semibold text-foreground">{result.title}</strong>.{" "}
                <a href={productUrl!} target="_top" className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline">
                  Open product <ExternalLink className="size-3.5" />
                </a>
              </>
            ) : (
              result.message
            )}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
