import { NextResponse } from "next/server";
import type mongoose from "mongoose";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { connectToDatabase } from "@/lib/mongodb";
import Guest from "@/lib/models/Guest";

interface RawGuestRecord {
  _id: mongoose.Types.ObjectId | string;
  guestCode: string;
  guestType?: "single" | "couple";
  firstName: string;
  lastName: string;
  email?: string | null;
  phone: string;
  attending: boolean;
  guestCount?: number | null;
  dietaryReq?: string | null;
  message?: string | null;
  tableNumber?: string | null;
  qrCode: string;
  checkedIn?: boolean | null;
  checkedInAt?: Date | string | null;
  createdAt: Date | string;
}

interface SerializedGuest {
  _id: string;
  guestCode: string;
  guestType: "single" | "couple";
  firstName: string;
  lastName: string;
  email: string | undefined;
  phone: string;
  attending: boolean;
  guestCount: number;
  dietaryReq: string;
  message: string | undefined;
  tableNumber: string | null;
  qrCode: string;
  checkedIn: boolean;
  checkedInAt: string | null;
  createdAt: string;
}

function serializeGuest(g: RawGuestRecord): SerializedGuest {
  return {
    _id: String(g._id),
    guestCode: g.guestCode,
    guestType: g.guestType ?? "single",
    firstName: g.firstName,
    lastName: g.lastName,
    email: g.email ?? undefined,
    phone: g.phone,
    attending: g.attending,
    guestCount: g.guestCount ?? 1,
    dietaryReq: g.dietaryReq ?? "Aucun",
    message: g.message ?? undefined,
    tableNumber: g.tableNumber ?? null,
    qrCode: g.qrCode,
    checkedIn: Boolean(g.checkedIn),
    checkedInAt: g.checkedInAt ? new Date(g.checkedInAt).toISOString() : null,
    createdAt: new Date(g.createdAt).toISOString(),
  };
}

export async function GET() {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    await connectToDatabase();

    const rawGuests = await Guest.find({})
      .sort({ createdAt: -1 })
      .lean<RawGuestRecord[]>();

    const guests = rawGuests.map(serializeGuest);

    let confirmedCount = 0;
    let declinedCount = 0;
    let totalExpectedGuests = 0;
    let assignedTablesCount = 0;
    let checkedInCount = 0;
    let checkedInPeople = 0;

    for (const guest of guests) {
      if (guest.attending === true) {
        confirmedCount += 1;
        totalExpectedGuests += guest.guestCount;
        if (typeof guest.tableNumber === "string" && guest.tableNumber.trim().length > 0) {
          assignedTablesCount += 1;
        }
      } else if (guest.attending === false) {
        declinedCount += 1;
      }

      if (guest.checkedIn === true) {
        checkedInCount += 1;
        checkedInPeople += guest.guestCount;
      }
    }

    const stats = {
      totalResponses: guests.length,
      confirmedCount,
      declinedCount,
      totalExpectedGuests,
      assignedTablesCount,
      checkedInCount,
      checkedInPeople,
    };

    return NextResponse.json(
      { guests, stats },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[Admin Guests GET Error]", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la récupération des invités." },
      { status: 500 }
    );
  }
}
