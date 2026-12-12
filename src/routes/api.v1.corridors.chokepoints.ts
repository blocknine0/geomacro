import { createFileRoute } from "@tanstack/react-router";
import { getLiveChokepoints } from "../lib/live-chokepoints.server";

export const Route = createFileRoute("/api/v1/corridors/chokepoints")({
  server: {
    handlers: {
      GET: async () => {
        const data = await getLiveChokepoints();
        return Response.json(data, {
          headers: {
            "Cache-Control": "public, max-age=120, s-maxage=300",
          },
        });
      },
    },
  },
});
