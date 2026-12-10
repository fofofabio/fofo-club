import type { Metadata } from "next";
import { Archivo, IBM_Plex_Mono, Spectral } from "next/font/google";

import { auth } from "@/auth";
import { leagueDate } from "@/lib/geoDaily";
import { listGeoResults } from "@/lib/geoResults";

import GeoBoard from "./GeoBoard";

// Loaded here rather than in app/fonts.ts, like the drift club's: this page
// wears the typography of a survey map and nothing else on the site should.
// Archivo's width axis gives the spaced, expanded caps of region names; the
// italic serif is the voice maps use for water; the mono carries the figures.
const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

const spectral = Spectral({
  weight: ["400", "500"],
  style: ["italic"],
  subsets: ["latin"],
  variable: "--font-spectral",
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
    <div className={`${archivo.variable} ${spectral.variable} ${plexMono.variable}`}>
      <GeoBoard
        initialResults={results}
        today={leagueDate(new Date())}
        canModerate={Boolean(session?.user?.id)}
      />
    </div>
  );
}
