import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { buildMarkdownResponse, maybeServeAgentSkills, maybeServeAuthMd, syncPublishedListingResponse, wantsMarkdownResponse, withAgentLinkHeaders } from "./lib/markdown-negotiation";
import { secureServerResponse } from "./lib/security-headers";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const authMd = maybeServeAuthMd(request);
      if (authMd) return secureServerResponse(authMd, request.url);
      const skillsRes = await maybeServeAgentSkills(request);
      if (skillsRes) return secureServerResponse(skillsRes, request.url);
      const handler = await getServerEntry();
      const wantsMd = wantsMarkdownResponse(request);
      const upstreamReq = wantsMd
        ? new Request(request.url, {
            method: "GET",
            headers: (() => {
              const h = new Headers(request.headers);
              h.set("accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8");
              return h;
            })(),
          })
        : request;
      const response = await handler.fetch(upstreamReq, env, ctx);
      const normalized = await syncPublishedListingResponse(request, await normalizeCatastrophicSsrResponse(response));
      if (wantsMd && normalized.status === 200 && (normalized.headers.get("content-type") ?? "").includes("text/html")) {
        const html = await normalized.text();
        return secureServerResponse(withAgentLinkHeaders(buildMarkdownResponse(html, request.method, normalized.headers), request), request.url);
      }
      return secureServerResponse(withAgentLinkHeaders(normalized, request), request.url);
    } catch (error) {
      console.error(error);
      const response = new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
      return secureServerResponse(response, request.url);
    }
  },
};
