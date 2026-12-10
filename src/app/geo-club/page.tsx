import type { Metadata } from "next";
import { Archivo, IBM_Plex_Mono, Pixelify_Sans } from "next/font/google";

import { auth } from "@/auth";
import { leagueDate } from "@/lib/geoDaily";
import { listGeoResults } from "@/lib/geoResults";
import { lakeMoment } from "@/lib/lakeClock";

import GeoBoard from "./GeoBoard";

// Loaded here rather than in app/fonts.ts, like the drift club's: this page
// takes its look from the Klarer See wallpaper behind it and nothing else on
// the site should. The pixel face matches the scene's sprites and is kept for
// headings and big figures; Archivo carries the text (its width axis gives the
// spaced caps of the small labels); the mono lines up the round figures.
const pixelify = Pixelify_Sans({
  subsets: ["latin"],
  variable: "--font-pixelify",
  display: "swap",
});

const archivo = Archivo({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Geo club",
  description: "Office league for the GeoGuessr daily challenge.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false },
  },
};

export default async function GeoClubPage() {
  const [results, session] = await Promise.all([listGeoResults(), auth()]);

  return (
    <div className={`${pixelify.variable} ${archivo.variable} ${plexMono.variable}`}>
      <GeoBoard
        initialResults={results}
        today={leagueDate(new Date())}
        canModerate={Boolean(session?.user?.id)}
        initialNight={lakeMoment(Date.now()).dark > 0.5}
      />
    </div>
  );
}
