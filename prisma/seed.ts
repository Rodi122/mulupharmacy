// MULUADU PHARMACY — Database seed script (CLI entry point).
// Run with: `bun run prisma/seed.ts` (or `bun run db:seed`)
//
// The actual seed logic lives in src/lib/seed.ts so it can be shared between
// this CLI script and the HTTP setup endpoint at /api/setup. This file is just
// a thin wrapper that calls runSeed() and disconnects the Prisma client.

import { db } from "../src/lib/db";
import { runSeed } from "../src/lib/seed";

async function main() {
  await runSeed();
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
