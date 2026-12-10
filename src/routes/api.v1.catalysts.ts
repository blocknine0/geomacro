import { createFileRoute } from "@tanstack/react-router";
import { forwardCatalystsToCsv, listForwardCatalysts, type CatalystCategory } from "../lib/forward-catalysts";

export const Route = createFileRoute("/api/v1/catalysts")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const rawDays = Number(url.searchParams.get("days") ?? "30");
        const days: 30 | 60 | 90 = rawDays === 90 ? 90 : rawDays === 60 ? 60 : 30;
        const catParam = (url.searchParams.get("category") ?? "all") as CatalystCategory | "all";
        const format = url.searchParams.get("format") ?? "json";
        const items = listForwardCatalysts({ days, category: catParam });

        if (format === "csv") {
          return new Response(forwardCatalystsToCsv(items), {
            headers: {
              "Content-Type": "text/csv; charset=utf-8",
              "Content-Disposition": `attachment; filename="geomacro-catalysts-${days}d.csv"`,
              "Cache-Control": "public, max-age=300",
            },
          });
        }

        return Response.json(
          {
            generated_at: new Date().toISOString(),
            horizon_days: days,
            count: items.length,
            catalysts: items,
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
