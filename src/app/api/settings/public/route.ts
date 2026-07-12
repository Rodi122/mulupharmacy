// GET /api/settings/public
// Unauthenticated. Returns only non-sensitive settings (pharmacy name,
// currency symbol, logo URL) for use on the login page and receipt header.

import { apiOk } from "@/lib/api";
import { getPublicSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getPublicSettings();
  return apiOk(settings);
}
