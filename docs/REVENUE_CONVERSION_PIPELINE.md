# Geomacro Revenue Conversion Pipeline

Status: OWNER-RECORDED CRM EVENTS · NO AUTOMATED SALES CONTACT

This pipeline extends the existing daily Auto-GTM prospect discovery. It is a lightweight operating queue for moving a lead from a technical-fit candidate to a buyer with evidence, then tracking a human-managed sales process.

It does not send email, DMs, replies, reminders or sales messages. It does not activate payment rails, marketplace listings or paid distribution.

## Daily operation

The existing Auto-GTM workflow runs daily at 13:30 UTC (19:00 Asia/Kolkata). It discovers recently active public GitHub projects, scores technical relevance, and writes the existing GTM artifact. The conversion pipeline then merges those candidates into a persistent state file, creates a stage report, and uploads the report with the GTM artifact.

The workflow uses a GitHub Actions cache to carry the state file between daily runs. This is best-effort operational continuity, not a durable CRM or financial ledger. The cache may expire or be evicted; do not use it as the sole record of customer agreements, personal contact information, or payments.

## Stages and evidence

| Stage | Meaning | Required evidence |
| --- | --- | --- |
| `DISCOVERED` | Public technical-fit candidate only | Public repository metadata; buying intent remains false |
| `QUALIFIED` | Explicit buyer-specific signal exists | Approved signal type plus an HTTPS evidence URL or non-sensitive reference and a short summary |
| `CONTACTED` | Owner confirms a permitted manual contact was actually sent | Human confirmation, contact channel, permission/relationship basis and timestamp |
| `REPLIED` | A response was received | Outcome, short non-sensitive summary and timestamp |
| `MEETING` | Discovery meeting booked or held | Meeting time and short summary |
| `TRIAL` | Buyer agreed to evaluate a bounded use case | Trial reference and short summary |
| `VERIFIED_PAID` | Owner reconciled a real customer payment | Receipt/transaction reference, positive USDC amount and owner confirmation |
| `DISQUALIFIED` | Not a suitable buyer | Reason |
| `DO_NOT_CONTACT` | Suppression request or contact prohibition | Reason; this stage cannot be re-opened |

A GitHub fit score is not buying intent. Qualification requires a buyer signal such as an inbound demo request, an integration request, a vendor evaluation, a commercial RFP, a pricing question, an explicit purchase question or an existing-customer expansion request.

## Recording updates

Open **Actions → Auto-GTM Daily Distribution → Run workflow**. Leave the normal dry-run setting unchanged unless you deliberately want the existing distribution workflow's normal behaviour. Put a one-line JSON array in the `pipeline_updates` input. Each run accepts at most 10 updates and one update per lead key.

A discovered GitHub lead uses its lowercase `owner/repository` as `lead_key`. For an inbound buyer who is not a GitHub candidate, use a stable lowercase slug.

### Qualify a discovered candidate

```json
[
  {
    "action": "update",
    "lead_key": "sample/treasury-mcp",
    "stage": "QUALIFIED",
    "buyer_signal_type": "integration_request",
    "evidence_url": "https://github.com/sample/treasury-mcp/issues/12",
    "evidence_summary": "Maintainer explicitly requested a treasury integration example."
  }
]
```

### Record a manually sent, permitted contact

Only record this after the owner has personally sent the message through a permitted channel. The workflow does not send it.

```json
[
  {
    "lead_key": "sample/treasury-mcp",
    "stage": "CONTACTED",
    "human_contact_confirmed": true,
    "contact_basis": "official_business_inquiry_channel",
    "contact_channel": "website_form",
    "contacted_at": "2026-12-28T12:00:00Z",
    "follow_up_at": "2026-12-31T12:00:00Z"
  }
]
```

Allowed contact bases: `recipient_requested_contact`, `existing_business_relationship`, `official_business_inquiry_channel`, `explicit_platform_opt_in`.

### Record a reply

```json
[
  {
    "lead_key": "sample/treasury-mcp",
    "stage": "REPLIED",
    "reply_outcome": "interested",
    "reply_summary": "Asked for a short walkthrough and API details.",
    "replied_at": "2026-12-29T09:30:00Z"
  }
]
```

Reply outcomes: `interested`, `needs_information`, `not_now`, `declined`. Do not paste private message bodies or personal details into workflow inputs.

### Record an inbound lead

```json
[
  {
    "action": "add_inbound",
    "lead_key": "acme-treasury",
    "lead_name": "Acme Treasury",
    "buyer_signal_type": "inbound_demo_request",
    "evidence_ref": "inbound:contact-form:2026-12-29:001",
    "evidence_summary": "A company representative requested a Geomacro demo through the official contact form."
  }
]
```

### Record meeting, trial and payment

For later stages, use `MEETING` with `meeting_at` and `meeting_summary`; `TRIAL` with `trial_reference` and `trial_summary`; and `VERIFIED_PAID` with `payment_reference`, `payment_amount_usdc`, `payment_verified_at` and `payment_verified_by_owner: true`.

Payment is marked **owner-attested**, not independently verified by this pipeline. A wallet balance or an unlinked aggregate ledger count is not accepted as customer revenue.

## Outputs

Each successful run uploads:

- `latest-run.json`: the existing GTM/prospect artifact plus pipeline counts.
- `revenue-pipeline-report.json`: stages, next actions, due follow-ups and owner-attested paid totals.

The report excludes personal email addresses and private message bodies. Follow-ups appear as manual tasks only. `DO_NOT_CONTACT` suppresses all further sales actions for that lead.
