import type { LinksFunction } from "react-router";
import { Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";
import appStyles from "./app.css?url";
import { MESH_POSTER_SCRIPT } from "./lib/meshPoster";
import { useClickSound } from "./lib/sound";

export const links: LinksFunction = () => [
  { rel: "preconnect", href: "https://cdn.shopify.com/" },
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
  {
    // Albert Sans [BRAND]; latin-ext is required for Azerbaijani (Ə, İ, ı, Ğ, Ş)
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Albert+Sans:wght@400;500;600;700;800&display=swap&subset=latin,latin-ext",
  },
  { rel: "stylesheet", href: appStyles },
  { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
  { rel: "alternate icon", href: "/favicon.ico" },
];

export default function App() {
  useClickSound();
  return (
    // Dark is the default app theme (spec §11.1); remove "dark" for the light theme
    // suppressHydrationWarning: the poster script sets a style var on <html> before hydration,
    // and report pages set data-verdict on it for the verdict theme (useVerdictTheme)
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <meta name="theme-color" content="#000B14" />
        <Meta />
        <Links />
        {/* Paints the saved mesh-gradient frame before first paint (see MeshGradient.tsx) */}
        <script dangerouslySetInnerHTML={{ __html: MESH_POSTER_SCRIPT }} />
      </head>
      <body>
        <Outlet />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
