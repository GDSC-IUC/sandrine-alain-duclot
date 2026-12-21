import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { connectToDatabase } from "@/lib/mongodb";
import Guest from "@/lib/models/Guest";
import InvitedGuest from "@/lib/models/InvitedGuest";

const UpdateGuestSchema = z.object({
  tableNumber: z
    .string()
    .trim()
    .max(40, "Le numéro ou nom de table ne doit pas dépasser 40 caractères.")
    .nullable()
    .optional(),
  attending: z.boolean().optional(),
  guestCount: z
    .number()
    .int("Le nombre de personnes doit être un entier.")
    .min(1, "Minimum 1 personne.")
    .max(10, "Maximum 10 personnes.")
    .optional(),
  checkedIn: z.boolean().optional(),
});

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
  invitedGuestId?: mongoose.Types.ObjectId | string | null;
  qrCode: string;
  checkedIn?: boolean | null;
  checkedInAt?: Date | string | null;
  createdAt: Date | string;
}

function serializeGuest(g: RawGuestRecord) {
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

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Identifiant d'invité invalide." },
        { status: 400 }
      );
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

    const parsed = UpdateGuestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données invalides", details: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const updates: {
      tableNumber?: string | null;
      attending?: boolean;
      guestCount?: number;
      checkedIn?: boolean;
      checkedInAt?: Date | null;
    } = {};

    if (data.tableNumber !== undefined) {
      updates.tableNumber = data.tableNumber === "" ? null : data.tableNumber;
    }
    if (data.attending !== undefined) {
      updates.attending = data.attending;
    }
    if (data.guestCount !== undefined) {
      updates.guestCount = data.guestCount;
    }
    if (data.checkedIn !== undefined) {
      updates.checkedIn = data.checkedIn;
      updates.checkedInAt = data.checkedIn ? new Date() : null;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "Aucune modification fournie." },
        { status: 400 }
      );
    }

    await connectToDatabase();

    const updatedGuest = await Guest.findByIdAndUpdate(
      id,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    ).lean<RawGuestRecord | null>();

    if (!updatedGuest) {
      return NextResponse.json(
        { error: "Invité introuvable." },
        { status: 404 }
      );
    }

    if (data.attending !== undefined) {
      const nextStatus = data.attending ? "confirmed" : "declined";
      const filter = updatedGuest.invitedGuestId
        ? {
            $or: [
              { rsvpGuestId: updatedGuest._id },
              {
                _id: updatedGuest.invitedGuestId,
                $or: [{ rsvpGuestId: updatedGuest._id }, { rsvpGuestId: null }],
              },
            ],
          }
        : { rsvpGuestId: updatedGuest._id };

      await InvitedGuest.updateMany(filter, {
        $set: { rsvpStatus: nextStatus },
      });
    }

    return NextResponse.json({
      success: true,
      guest: serializeGuest(updatedGuest),
    });
  } catch (error) {
    console.error("[Admin Guest PATCH Error]", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la mise à jour de l'invité." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Identifiant d'invité invalide." },
        { status: 400 }
      );
    }

    await connectToDatabase();

    const deletedGuest = await Guest.findByIdAndDelete(id).lean<RawGuestRecord | null>();
    if (!deletedGuest) {
      return NextResponse.json(
        { error: "Invité introuvable." },
        { status: 404 }
      );
    }

    await InvitedGuest.updateMany(
      { rsvpGuestId: deletedGuest._id },
      { $set: { rsvpGuestId: null, rsvpStatus: "pending" } }
    );

    if (deletedGuest.invitedGuestId) {
      await InvitedGuest.updateOne(
        {
          _id: deletedGuest.invitedGuestId,
          $or: [{ rsvpGuestId: deletedGuest._id }, { rsvpGuestId: null }],
        },
        { $set: { rsvpGuestId: null, rsvpStatus: "pending" } }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Admin Guest DELETE Error]", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la suppression de l'invité." },
      { status: 500 }
    );
  }
}
