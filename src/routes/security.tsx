import { createFileRoute } from "@tanstack/react-router";
import { EditorialPage } from "@/components/editorial-page";

const TITLE = "Security, Audits & Data Provenance · Geomacro";
const DESCRIPTION =
  "Automated security posture, OpenSSF Scorecard 7.4/10, CSA STAR Level 1 CAIQ v4.1.0 self-assessment listing (not an independent certification), NVIDIA SkillSpector v2.14.0 risk score 0/100, Ed25519 signed Risk Gate verification, and commercial data provenance for Geomacro.";
const URL = "https://geomacro.live/security";

export const Route = createFileRoute("/security")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      {
        name: "robots",
        content: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
      },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: URL },
      { property: "og:image", content: "https://geomacro.live/og-image-v2.png" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: SecurityPage,
});

function SecurityPage() {
  return (
    <EditorialPage
      eyebrow="Security & Trust"
      title="Verifiable security posture and clean IP."
      intro="Publicly auditable CI/CD security checks, cryptographic Risk Gate signing, and transparent data provenance."
      items={[
        {
          title: "OpenSSF Scorecard: 7.4 / 10",
          text: "10/10 on Vulnerabilities, CodeQL SAST, Fuzzing, Dangerous-Workflow, Binary-Artifacts, and CI-Tests; 9/10 on Pinned-Dependencies.",
          href: "https://scorecard.dev/viewer/?uri=github.com/blocknine0/geomacro",
          label: "Inspect live Scorecard",
        },
        {
          title: "Self-Assessed Cloud Trust (CAIQ v4.1.0)",
          text: "CSA STAR Level 1 CAIQ v4.1.0 self-assessment listed on the Cloud Security Alliance STAR Registry (Listed Since: 12/14/2026). This is not an independent certification.",
          href: "https://cloudsecurityalliance.org/star",
          label: "About CSA STAR",
        },
        {
          title: "NVIDIA SkillSpector v2.14.0: 0 / 100",
          text: "Static Official MCP Registry scan across 3 GeoMacro entries returned risk_score 0 (0 findings on io.github.blocknine0/geomacro 1.0.0 & 1.1.0; 1 info note MCP-PACKAGE-SHA256 unavailable on geomacro-risk-gate-mcp 1.0.2). Scanned Dec 21, 2026.",
          href: "https://github.com/NVIDIA/SkillSpector",
          label: "About NVIDIA SkillSpector",
        },
        {
          title: "Ed25519 Signed & Fail-Closed",
          text: "Every Risk Object is cryptographically signed via Ed25519. Calls with insufficient evidence fail closed at $0 charge.",
          href: "/v1/risk-stream/commercial-public-key",
          label: "View public signing key",
        },
        {
          title: "Data Provenance & Clean IP",
          text: "100% solo-authored codebase and derived-intelligence pipeline using governed public/institutional feeds. Raw third-party articles are never resold.",
          href: "/about",
          label: "Read About & Trust",
        },
      ]}
      note="Security vulnerability disclosures: security@geomacro.live or /.well-known/security.txt. Independent external certifications are never claimed unless completed."
    >
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <a
          href="https://scorecard.dev/viewer/?uri=github.com/blocknine0/geomacro"
          target="_blank"
          rel="noreferrer"
        >
          <img
            src="https://api.scorecard.dev/projects/github.com/blocknine0/geomacro/badge"
            alt="OpenSSF Scorecard"
            className="h-5"
          />
        </a>
        <a
          href="https://github.com/NVIDIA/SkillSpector"
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-5 items-center rounded border border-emerald-500/30 bg-emerald-500/10 px-2 font-mono text-[11px] font-medium text-emerald-500"
        >
          SkillSpector v2.14.0 · Risk Score 0/100
        </a>
      </div>
    </EditorialPage>
  );
}
