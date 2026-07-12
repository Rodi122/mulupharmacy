// MULUADU PHARMACY — One-time setup endpoint.
// POST /api/setup
// Body: { "key": "..." }
//
// Lets a non-technical user seed the production database with a single HTTP
// request after deploying to Vercel (no CLI access needed). Protected by a
// shared setup key (process.env.SETUP_KEY) instead of auth — because no users
// exist yet on a fresh deploy.
//
// Behavior:
//   - If SETUP_KEY env var is not set → 403 "Setup key not configured"
//   - If body.key does not match SETUP_KEY → 403 "Invalid setup key"
//   - If database already has users → 200 { success, alreadySetup: true }
//   - Otherwise → runs runSeed() and returns 200 { success, message, counts }
//   - On error → 500 { error, message }
//
// Idempotent: calling it multiple times is safe. The underlying runSeed() also
// guards against duplicate creation.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { runSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // generous timeout for first-deploy cold starts

export async function POST(request: Request) {
  try {
    // --- Validate setup key ------------------------------------------------
    const setupKey = process.env.SETUP_KEY;
    if (!setupKey || setupKey.trim() === "") {
      return NextResponse.json(
        {
          success: false,
          error: "SETUP_KEY_NOT_CONFIGURED",
          message:
            "Setup key not configured. Set the SETUP_KEY environment variable in your hosting provider before calling this endpoint.",
        },
        { status: 403 },
      );
    }

    let body: { key?: string } = {};
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "INVALID_JSON",
          message: "Request body must be valid JSON with a `key` field.",
        },
        { status: 400 },
      );
    }

    if (!body.key || body.key !== setupKey) {
      return NextResponse.json(
        {
          success: false,
          error: "INVALID_SETUP_KEY",
          message: "Invalid setup key.",
        },
        { status: 403 },
      );
    }

    // --- Already-seeded check ---------------------------------------------
    const userCount = await db.user.count();
    if (userCount > 0) {
      return NextResponse.json({
        success: true,
        alreadySetup: true,
        message: "Database already seeded. Login with your owner credentials.",
      });
    }

    // --- Run the seed ------------------------------------------------------
    const result = await runSeed();

    return NextResponse.json({
      success: true,
      alreadySetup: false,
      message: result.message,
      counts: result.counts,
      credentials: {
        owner: {
          email: "muluadupharmacy@gmail.com",
          note: "Use the password you set during initial deployment (default: mulu@122122).",
        },
        admin: {
          email: "admin@pharmacy.com",
          note: "Default password: admin123. Please change it after first login.",
        },
      },
    });
  } catch (error) {
    console.error("[/api/setup] Seed failed:", error);
    const message =
      error instanceof Error ? error.message : "Unknown error during setup.";
    return NextResponse.json(
      {
        success: false,
        error: "SETUP_FAILED",
        message,
      },
      { status: 500 },
    );
  }
}

// Also support GET for a quick health/info check (no key required, just tells
// the caller whether setup is needed). Useful for browser-based checks.
export async function GET() {
  try {
    const userCount = await db.user.count();
    return NextResponse.json({
      success: true,
      needsSetup: userCount === 0,
      userCount,
      setupKeyConfigured: Boolean(
        process.env.SETUP_KEY && process.env.SETUP_KEY.trim() !== "",
      ),
    });
  } catch (error) {
    console.error("[/api/setup] GET check failed:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Database not reachable.",
      },
      { status: 500 },
    );
  }
}
