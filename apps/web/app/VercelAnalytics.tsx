"use client";

import { Analytics } from "@vercel/analytics/next";

export function VercelAnalytics() {
  // Query strings can carry attendee names and emails, which must not be sent to analytics.
  return <Analytics beforeSend={(event) => ({ ...event, url: event.url.split("?")[0] })} />;
}
