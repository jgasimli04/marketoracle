/**
 * "How we score": what goes into every score, the verdict and the forecast, in
 * plain words. Shown in the app (/app/how-we-score) and publicly (/how-we-score)
 * for shared reports and app store reviewers.
 *
 * Deliberately qualitative: it names the inputs and which way each one pushes a
 * score, never the points, weights, cut-offs or data suppliers. Those live in
 * app/services/nicheAnalysis.server.ts and generateRecommendations in
 * app/services/analyze.server.ts and must not be copied here.
 */
import type { ReactNode } from "react";
import { DISCLAIMER, FORECAST_MIN_DAYS } from "~/lib/report";
import { Section } from "./Results";

export function ScoringGuide() {
  return (
    <div className="grid grid-cols-12 gap-4">
      <Section title="Where the numbers come from" className="lg:col-span-12">
        <Rules>
          <Rule term="Prices and sellers">Live shopping listings for your keyword in the market you pick.</Rule>
          <Rule term="Search demand">
            Live search data: related searches, the questions buyers ask and how established the category is.
          </Rule>
          <Rule term="News">Recent coverage from thousands of publishers, each article tagged positive, neutral or negative.</Rule>
          <Rule term="Trade alerts">Recent trade and regulatory news that could affect your product, plus current tariffs.</Rule>
          <Rule term="History">
            Earlier analyses of the same keyword and market, pooled anonymously across Oraken stores. They
            power the price forecast and trend lines. No store can see what another store searched.
          </Rule>
        </Rules>
        <Note>
          Each report shows when every source was checked. If a source doesn’t respond, the report says so and the
          verdict is worked out from the rest.
        </Note>
      </Section>

      <Section title="Demand" className="lg:col-span-6">
        <Lead>How much people search for and ask about the product. It rises with:</Lead>
        <Drivers
          up={["More related searches", "More questions from buyers", "A well-established category in search results"]}
        />
      </Section>

      <Section title="Competition" className="lg:col-span-6">
        <Lead>Shown as ease of competing: higher means easier. It falls with:</Lead>
        <Drivers
          down={[
            "More sellers in the listings",
            "A bigger share of listings on large marketplaces*",
            "A few sellers holding most of the listings",
            "Top products with many reviews you’d need to match",
          ]}
        />
        <Note>*Amazon, eBay, Walmart, Target, AliExpress, Etsy, Wayfair, Costco and Best Buy.</Note>
      </Section>

      <Section title="Price health" className="lg:col-span-6">
        <Lead>Whether prices leave room for margin.</Lead>
        <Drivers
          up={["A wide spread of prices (room for a premium product)", "A higher average price"]}
          down={["Tightly bunched prices (buyers compare on price)", "Listings far below the average", "A low average price"]}
        />
      </Section>

      <Section title="Opportunity and overall" className="lg:col-span-6">
        <Rules>
          <Rule term="Opportunity">Combines demand, ease of competing and price health.</Rule>
          <Rule term="Overall">Combines opportunity with demand and price health.</Rule>
          <Rule term="Sentiment">The balance of positive and negative news. 50 is neutral.</Rule>
          <Rule term="Suggested entry price">A price below most current listings, to test the market.</Rule>
        </Rules>
        <Note>Every score runs from 0 to 100. Select any score in a report to see what drove it.</Note>
      </Section>

      <Section title="The verdict: Enter, Wait or Avoid" className="lg:col-span-12">
        <Lead>The verdict weighs the market scores against risks found in the news and trade data.</Lead>
        <Drivers
          up={["Strong demand", "Room to compete", "Healthy prices", "Positive news coverage", "Prices forecast to rise"]}
          down={[
            "A crowded market or one dominated by big players",
            "Negative or worsening news coverage",
            "Prices forecast to fall",
            "Trade or regulatory alerts for the product",
            "High tariffs",
          ]}
        />
        <Rules>
          <Rule term="Enter">The market looks favourable and risks are low.</Rule>
          <Rule term="Wait">Mixed signals or moderate risk. Test small before you stock up.</Rule>
          <Rule term="Avoid">A weak market or risks that outweigh the opportunity.</Rule>
        </Rules>
        <Note>If news is unavailable, the verdict is based on the market alone and the report says so.</Note>
      </Section>

      <Section title="7-day price forecast" className="lg:col-span-6">
        <Lead>
          A trend line through recent average prices for your keyword, carried a week forward. It unlocks once there
          are {FORECAST_MIN_DAYS} days of history; add a keyword to your watchlist to build it.
        </Lead>
        <Rules>
          <Rule term="Confidence">How closely past prices follow the trend: high, medium or low.</Rule>
        </Rules>
      </Section>

      <Section title="Data confidence" className="lg:col-span-6">
        <Lead>How much data stands behind a report.</Lead>
        <Rules>
          <Rule term="High">20 or more listings, 3 or more news articles and 7 or more days of history.</Rule>
          <Rule term="Medium">10 or more listings.</Rule>
          <Rule term="Low">Fewer than 10 listings.</Rule>
        </Rules>
      </Section>

      <Section title={DISCLAIMER} className="bg-secondary lg:col-span-12">
        <Lead>
          Oraken reads public signals; it can’t see sales volumes, your costs, ad prices or what competitors
          plan next. Shopping results show a sample of listings, not the whole market, and news tone is tagged
          automatically. Use a verdict as a starting point for your own research, not as a promise of results.
        </Lead>
      </Section>
    </div>
  );
}

function Lead({ children }: { children: ReactNode }) {
  return <p className="max-w-[72ch] text-sm text-muted-foreground">{children}</p>;
}

function Note({ children }: { children: ReactNode }) {
  return <p className="max-w-[72ch] text-xs text-muted-foreground">{children}</p>;
}

function Rules({ children }: { children: ReactNode }) {
  return <dl className="grid gap-x-6 gap-y-2.5 text-sm sm:grid-cols-[180px_1fr]">{children}</dl>;
}

function Rule({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="contents">
      <dt className="font-semibold">{term}</dt>
      <dd className="text-muted-foreground">{children}</dd>
    </div>
  );
}

/** What raises and what lowers a score, without amounts. */
function Drivers({ up = [], down = [] }: { up?: string[]; down?: string[] }) {
  return (
    <div className="grid gap-3 text-sm sm:grid-cols-2">
      {up.length > 0 && <DriverList title="Raises it" items={up} />}
      {down.length > 0 && <DriverList title="Lowers it" items={down} />}
    </div>
  );
}

function DriverList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="grid content-start gap-1.5">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</p>
      <ul className="grid gap-1">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
