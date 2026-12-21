import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { connectToDatabase } from "@/lib/mongodb";
import Guest from "@/lib/models/Guest";
import InvitedGuest from "@/lib/models/InvitedGuest";

const BulkDeleteGuestsSchema = z.union([
  z.strictObject({
    deleteAll: z.literal(true),
  }),
  z.strictObject({
    ids: z
      .array(z.string().trim().min(1, "Un ou plusieurs identifiants sont invalides."))
      .min(1, "Sélectionnez au moins un invité.")
      .max(500, "Vous ne pouvez pas supprimer plus de 500 invités à la fois."),
  }),
]);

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

export async function DELETE(req: NextRequest) {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Corps de requête JSON invalide." },
        { status: 400 }
      );
    }

    const parsed = BulkDeleteGuestsSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssueMessage = parsed.error.issues[0]?.message;
      const errorMessage =
        firstIssueMessage && firstIssueMessage !== "Invalid input"
          ? firstIssueMessage
          : "Données invalides.";
      return NextResponse.json(
        { error: errorMessage, details: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    if ("deleteAll" in parsed.data) {
      await connectToDatabase();
      const result = await Guest.deleteMany({});
      await InvitedGuest.updateMany(
        {},
        { $set: { rsvpGuestId: null, rsvpStatus: "pending" } }
      );
      return NextResponse.json({
        success: true,
        deletedCount: result.deletedCount ?? 0,
      });
    }

    const uniqueIds = Array.from(new Set(parsed.data.ids));
    if (!uniqueIds.every((id) => mongoose.Types.ObjectId.isValid(id))) {
      return NextResponse.json(
        { error: "Un ou plusieurs identifiants sont invalides." },
        { status: 400 }
      );
    }

    await connectToDatabase();

    const guestsToDelete = await Guest.find(
      { _id: { $in: uniqueIds } },
      { _id: 1, invitedGuestId: 1 }
    ).lean<
      Array<{
        _id: mongoose.Types.ObjectId | string;
        invitedGuestId?: mongoose.Types.ObjectId | string | null;
      }>
    >();

    const deletedObjectIds = guestsToDelete.map((guest) => guest._id);
    const linkedInvitedIds = guestsToDelete
      .map((guest) => guest.invitedGuestId)
      .filter((id): id is mongoose.Types.ObjectId | string => id != null);

    const result = await Guest.deleteMany({
      _id: { $in: uniqueIds },
    });

    if (deletedObjectIds.length > 0) {
      await InvitedGuest.updateMany(
        { rsvpGuestId: { $in: deletedObjectIds } },
        { $set: { rsvpGuestId: null, rsvpStatus: "pending" } }
      );
    }

    if (linkedInvitedIds.length > 0) {
      await InvitedGuest.updateMany(
        {
          _id: { $in: linkedInvitedIds },
          $or: [{ rsvpGuestId: { $in: deletedObjectIds } }, { rsvpGuestId: null }],
        },
        { $set: { rsvpGuestId: null, rsvpStatus: "pending" } }
      );
    }

    return NextResponse.json({
      success: true,
      deletedCount: result.deletedCount ?? 0,
    });
  } catch (error) {
    if (error instanceof mongoose.Error.CastError) {
      return NextResponse.json(
        { error: "Un ou plusieurs identifiants sont invalides." },
        { status: 400 }
      );
    }
    console.error("[Admin Guests Bulk DELETE Error]", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la suppression des invités." },
      { status: 500 }
    );
  }
}
