import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { connectToDatabase } from "@/lib/mongodb";
import Guest from "@/lib/models/Guest";

const VerifySchema = z.object({
  code: z.string().trim().min(1, "Code requis"),
  checkIn: z.boolean().optional().default(false),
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

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractLookupCode(rawCode: string): string {
  try {
    const parsed: unknown = JSON.parse(rawCode);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "id" in parsed &&
      typeof (parsed as { id?: unknown }).id === "string"
    ) {
      return (parsed as { id: string }).id.trim();
    }
  } catch {
    // Raw non-JSON code input
  }

  return rawCode.trim().replace(/^#/, "");
}

export async function POST(req: NextRequest) {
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

    const parsed = VerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données invalides", details: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    const { code, checkIn } = parsed.data;
    const lookup = extractLookupCode(code);

    if (!lookup) {
      return NextResponse.json({
        valid: false,
        status: "not_found",
        message: "Code invalide : aucun invité trouvé.",
      });
    }

    await connectToDatabase();

    let guest = await Guest.findOne({ guestCode: lookup }).lean<RawGuestRecord | null>();

    if (!guest && /^[a-f0-9-]{6,36}$/i.test(lookup)) {
      const matches = await Guest.find({
        guestCode: { $regex: `^${escapeRegex(lookup)}`, $options: "i" },
      })
        .limit(2)
        .lean<RawGuestRecord[]>();

      if (matches.length > 1) {
        return NextResponse.json({
          valid: false,
          status: "ambiguous",
          message:
            "Plusieurs invités correspondent à ce préfixe. Saisissez plus de caractères ou scannez le QR complet.",
        });
      }

      if (matches.length === 1) {
        guest = matches[0];
      }
    }

    if (!guest) {
      return NextResponse.json({
        valid: false,
        status: "not_found",
        message: "Code invalide : aucun invité trouvé.",
      });
    }

    if (!guest.attending) {
      return NextResponse.json({
        valid: false,
        status: "not_attending",
        message: "Cet invité avait indiqué ne pas être présent(e).",
        guest: serializeGuest(guest),
      });
    }

    if (guest.checkedIn) {
      return NextResponse.json({
        valid: true,
        status: "already_checked_in",
        message: "Cet invité a déjà été validé à l'entrée.",
        guest: serializeGuest(guest),
      });
    }

    if (checkIn === true) {
      // Atomic check-in prevents concurrent scans from checking in the same pass twice.
      const updatedGuest = await Guest.findOneAndUpdate(
        { _id: guest._id, attending: true, checkedIn: { $ne: true } },
        { $set: { checkedIn: true, checkedInAt: new Date() } },
        { returnDocument: "after" }
      ).lean<RawGuestRecord | null>();

      if (!updatedGuest) {
        const latestGuest = await Guest.findById(guest._id).lean<RawGuestRecord | null>();
        if (!latestGuest) {
          return NextResponse.json({
            valid: false,
            status: "not_found",
            message: "Code invalide : aucun invité trouvé.",
          });
        }
        if (!latestGuest.attending) {
          return NextResponse.json({
            valid: false,
            status: "not_attending",
            message: "Cet invité avait indiqué ne pas être présent(e).",
            guest: serializeGuest(latestGuest),
          });
        }
        return NextResponse.json({
          valid: true,
          status: "already_checked_in",
          message: "Cet invité a déjà été validé à l'entrée.",
          guest: serializeGuest(latestGuest),
        });
      }

      return NextResponse.json({
        valid: true,
        status: "checked_in",
        message: "Entrée validée avec succès ! Bienvenue.",
        guest: serializeGuest(updatedGuest),
      });
    }

    return NextResponse.json({
      valid: true,
      status: "valid",
      message: "Passe valide — prêt pour validation d'entrée.",
      guest: serializeGuest(guest),
    });
  } catch (error) {
    console.error("[Admin Verify POST Error]", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la vérification du passe." },
      { status: 500 }
    );
  }
}
