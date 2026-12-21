import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Guest from "@/lib/models/Guest";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

export async function GET(req: NextRequest) {
  const code = new URL(req.url).searchParams.get("code")?.trim();

  if (!code || !UUID_REGEX.test(code)) {
    return NextResponse.json(
      { exists: false, error: "Code invalide." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    await connectToDatabase();

    const guest = await Guest.findOne({ guestCode: code })
      .select(
        "_id guestCode guestType guestCount firstName lastName attending tableNumber qrCode"
      )
      .lean();

    if (!guest) {
      return NextResponse.json(
        { exists: false },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        exists: true,
        guest: {
          id: String(guest._id),
          guestCode: guest.guestCode,
          guestType: guest.guestType ?? "single",
          guestCount: guest.guestCount ?? 1,
          firstName: guest.firstName,
          lastName: guest.lastName,
          attending: guest.attending,
          tableNumber: guest.tableNumber ?? null,
          qrCode: guest.qrCode,
        },
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("[RSVP Pass GET Error]", error);
    return NextResponse.json(
      { exists: false, error: "Erreur serveur." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
