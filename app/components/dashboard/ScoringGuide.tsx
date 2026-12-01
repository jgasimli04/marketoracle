/**
 * "How we score": every score, the verdict and the forecast in plain words.
 * Shown in the app (/app/how-we-score) and publicly (/how-we-score) for shared
 * reports and app store reviewers.
 *
 * Mirrors app/services/nicheAnalysis.server.ts (scores, market read) and
 * generateRecommendations in app/services/analyze.server.ts (risk points,
 * verdict). When a threshold changes there, change it here too.
 */
import type { ReactNode } from "react";
import { DISCLAIMER, FORECAST_MIN_DAYS } from "~/lib/report";
import { Section } from "./Results";

export function ScoringGuide() {
  return (
    <div className="grid grid-cols-12 gap-4">
      <Section title="Where the numbers come from" className="lg:col-span-12">
        <Rules>
          <Rule term="Prices and sellers">
            Google Shopping: up to 40 listings for your keyword in the market you pick.
          </Rule>
          <Rule term="Search demand">
            Google Search: related searches, “People also ask” questions and the number of results.
          </Rule>
          <Rule term="News">
            NewsData: articles from the last 24 hours, each tagged positive, neutral or negative.
          </Rule>
          <Rule term="Trade alerts">
            NewsData: trade and regulatory news from the last 48 hours that mentions your product or imports in
            general, plus current tariff rates.
          </Rule>
          <Rule term="History">
            Your earlier analyses of the same keyword and market. They power the price forecast and trend lines.
          </Rule>
        </Rules>
        <Note>
          Each report shows when every source was checked. If a source doesn’t respond, the report says so and the
          verdict is worked out from the rest.
        </Note>
      </Section>

      <Section title="Demand" className="lg:col-span-6">
        <Lead>How much people search for and ask about the product. Starts at 0 and adds:</Lead>
        <Points
          items={[
            ["8 points per related search", "up to 40"],
            ["15 points per buyer question", "up to 30"],
            ["Google shows 10 or more results", "+20"],
            ["Google shows 5 to 9 results", "+10"],
            ["At least 5 related searches and 2 questions", "+10 bonus"],
          ]}
        />
      </Section>

      <Section title="Competition" className="lg:col-span-6">
        <Lead>
          Shown as ease of competing: higher means easier. Starts at 100 (an open market) and takes away:
        </Lead>
        <Points
          items={[
            ["6 to 15 sellers / 16 to 30 / more than 30", "−20 / −40 / −60"],
            ["Each 1% of listings on big marketplaces*", "−0.3"],
            ["Top 3 sellers hold more than 50% / 70% of listings", "−10 / −20"],
            ["Top 5 products average more than 50 / 200 / 500 reviews", "−5 / −10 / −20"],
          ]}
        />
        <Note>*Amazon, eBay, Walmart, Target, AliExpress, Etsy, Wayfair, Costco and Best Buy.</Note>
      </Section>

      <Section title="Price health" className="lg:col-span-6">
        <Lead>Whether prices leave room for margin. Starts at 50 and adjusts:</Lead>
        <Points
          items={[
            ["Price spread very wide / wide / moderate / tight", "+25 / +15 / +5 / −10"],
            ["Cheapest listing more than 50% / 70% below average", "−10 / −20"],
            ["Average price under 15 / under 25 / over 50", "−15 / −5 / +10"],
          ]}
        />
        <Note>
          Spread is how far prices sit from the average (standard deviation ÷ average): over 50% is very wide, over
          30% wide, over 15% moderate. Prices are in the market’s own currency.
        </Note>
      </Section>

      <Section title="Opportunity and overall" className="lg:col-span-6">
        <Rules>
          <Rule term="Opportunity">35% demand + 40% ease of competing + 25% price health.</Rule>
          <Rule term="Overall">50% opportunity + 25% demand + 25% price health.</Rule>
          <Rule term="Sentiment">
            (positive articles − negative articles) ÷ all articles. Shown from 0 to 100, where 50 is neutral.
          </Rule>
          <Rule term="Suggested entry price">The price that’s cheaper than 3 in 4 listings.</Rule>
        </Rules>
        <Note>Every score is rounded and kept between 0 and 100. Select any score in a report to see its arithmetic.</Note>
      </Section>

      <Section title="The verdict: Enter, Wait or Avoid" className="lg:col-span-12">
        <Lead>
          <strong className="font-semibold text-foreground">Step 1: read the market from the scores.</strong> Below,
          “crowding” is the opposite of ease of competing (100 − ease).
        </Lead>
        <Rules>
          <Rule term="Weak">Crowding is 90 or more, or crowding is 85 or more while demand is under 40.</Rule>
          <Rule term="Strong">
            Overall is 65 or more with crowding under 50 and demand 50 or more; or overall is 70 or more with demand 60
            or more.
          </Rule>
          <Rule term="Mixed">Anything else.</Rule>
        </Rules>
        <Lead>
          <strong className="font-semibold text-foreground">Step 2: add up risk points.</strong>
        </Lead>
        <Points
          items={[
            ["Market read is weak / mixed", "+40 / +20"],
            ["News sentiment below −30%", "+20"],
            ["Sentiment getting worse over the past week", "+10"],
            ["Price forecast falling, with at least 40% confidence", "+15"],
            ["Each relevant trade alert", "+10"],
            ["Tariff rate above 20%", "+15"],
            ["Crowding 70 or more", "+15"],
          ]}
        />
        <Rules>
          <Rule term="Avoid">50 or more risk points, or a weak market read.</Rule>
          <Rule term="Wait">25 or more risk points, or a mixed market read.</Rule>
          <Rule term="Enter">Everything else.</Rule>
          <Rule term="Risk level">High at 40 or more points, medium at 20 or more, low below 20.</Rule>
        </Rules>
        <Note>
          If news is unavailable, sentiment adds no risk points and the verdict says it was left out.
        </Note>
      </Section>

      <Section title="7-day price forecast" className="lg:col-span-6">
        <Lead>
          A straight trend line through the daily average price of your past analyses (up to 30 days), carried 7 days
          forward. It unlocks after {FORECAST_MIN_DAYS} days of tracking; add a keyword to your watchlist to build that
          history.
        </Lead>
        <Rules>
          <Rule term="Confidence">
            How closely past prices follow the line (R²): high at 70% or more, medium at 40%, low at 20%.
          </Rule>
          <Rule term="Rising or falling">The line moves more than 0.50 a day.</Rule>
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
          MarketOracle reads public signals; it can’t see sales volumes, your costs, ad prices or what competitors
          plan next. Google Shopping shows a sample of listings, not the whole market, and news tone is tagged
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

/** "What happens → points" rows, like the score explanation panel in a report. */
function Points({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm tabular-nums">
      {items.map(([label, points]) => (
        <div key={label} className="contents">
          <dt>{label}</dt>
          <dd className="text-right font-medium whitespace-nowrap">{points}</dd>
        </div>
      ))}
    </dl>
  );
}
