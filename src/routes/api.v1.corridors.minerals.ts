import { createFileRoute } from "@tanstack/react-router";
import { listCriticalMineralProfiles } from "../lib/paid-risk-gate-minerals-matrix";

export const Route = createFileRoute("/api/v1/corridors/minerals")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
        const restriction = (url.searchParams.get("restriction") ?? "").trim().toUpperCase();
        let profiles = listCriticalMineralProfiles();
        if (q) {
          profiles = profiles.filter(
            (p) =>
              p.country_iso3.toLowerCase().includes(q) ||
              p.key_minerals.some((m) => m.toLowerCase().includes(q)) ||
              p.affected_hs_codes.some((h) => h.includes(q)),
          );
        }
        if (restriction && restriction !== "ALL") {
          profiles = profiles.filter((p) => p.export_restriction_tier === restriction);
        }
        return Response.json(
          {
            generated_at: new Date().toISOString(),
            total_countries: profiles.length,
            source_attribution: "GeoMacro Critical Minerals Matrix (BGS, US DOE, USGS, IRA FEOC aligned)",
            profiles,
          },
          {
            headers: {
              "Cache-Control": "public, max-age=300, s-maxage=900",
            },
          },
        );
      },
    },
  },
});
