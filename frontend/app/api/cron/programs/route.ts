import { programsApi } from "@/lib/api/programs";
import { defineRoute } from "@/server/http";
import { syncPrograms } from "@/server/programs";

// The sync reads the program list, then the changed program pages one at a time (8 s timeout each); no page read
// starts after the 40 s budget, so a run ends by 48 s (tests/programs/sync.test.ts).
export const maxDuration = 60;

// GET /api/cron/programs (weekly Vercel Cron, Authorization: Bearer $CRON_SECRET) → { ok, count, error?, pages? }
// (programsApi.cron). 200 even when the upstream failed: the run itself is recorded with recordSync.
export const GET = defineRoute(programsApi.cron, async () => syncPrograms());
