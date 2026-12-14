import { createHash, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Guest from "@/lib/models/Guest";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

function isAuthorizedCronRequest(req: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (typeof cronSecret !== "string" || cronSecret.trim().length === 0) {
    return true;
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const expectedHeader = `Bearer ${cronSecret}`;

  // Compare fixed-length SHA-256 digests so timingSafeEqual never leaks length or timing.
  const actualHash = createHash("sha256").update(authHeader, "utf8").digest();
  const expectedHash = createHash("sha256").update(expectedHeader, "utf8").digest();

  return timingSafeEqual(actualHash, expectedHash);
}

export async function GET(req: NextRequest) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const conn = await connectToDatabase();
    if (!conn.connection.db) {
      throw new Error("MongoDB database instance is unavailable.");
    }

    await conn.connection.db.admin().ping();
    await Guest.estimatedDocumentCount();

    return NextResponse.json(
      {
        status: "ok",
        db: "connected",
        timestamp: new Date().toISOString(),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("[Health Check Error]", error);
    return NextResponse.json(
      {
        status: "error",
        db: "disconnected",
        timestamp: new Date().toISOString(),
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
