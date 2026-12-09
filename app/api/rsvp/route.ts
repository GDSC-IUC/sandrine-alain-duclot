import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Guest from "@/lib/models/Guest";
import QRCode from "qrcode";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";

const RsvpSchema = z.object({
  guestType: z.enum(["single", "couple"]).default("single"),
  firstName: z.string().trim().min(1, "Prénom requis"),
  lastName: z.string().trim().min(1, "Nom requis"),
  email: z
    .string()
    .trim()
    .pipe(z.union([z.literal(""), z.email("Email invalide")]))
    .optional(),
  phone: z.string().trim().min(8, "Téléphone requis"),
  attending: z.boolean(),
  guestCount: z.number().int().min(1).max(10).optional(),
  dietaryReq: z.string().default("Aucun"),
  message: z.string().optional(),
});

function isMongoDuplicateKeyError(
  error: unknown
): error is { code: number; keyPattern?: Record<string, unknown> } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = RsvpSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données invalides", details: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const normalizedPhone = data.phone.replace(/[\s\-().]/g, "");
    if (normalizedPhone.length < 8) {
      return NextResponse.json(
        { error: "Numéro de téléphone invalide (minimum 8 caractères)." },
        { status: 400 }
      );
    }

    const normalizedEmail =
      data.email && data.email.trim().length > 0
        ? data.email.trim().toLowerCase()
        : undefined;

    const guestCount =
      data.guestCount ?? (data.guestType === "couple" ? 2 : 1);

    await connectToDatabase();

    // Check duplicate normalized phone
    const existingPhone = await Guest.findOne({ phone: normalizedPhone }).lean();
    if (existingPhone) {
      return NextResponse.json(
        { error: "Ce numéro de téléphone a déjà été enregistré." },
        { status: 409 }
      );
    }

    // Check duplicate email only when provided
    if (normalizedEmail) {
      const existingEmail = await Guest.findOne({ email: normalizedEmail }).lean();
      if (existingEmail) {
        return NextResponse.json(
          { error: "Cette adresse email a déjà été enregistrée." },
          { status: 409 }
        );
      }
    }

    // Generate unique guest code & QR payload
    const guestCode = uuidv4();
    const qrContent = JSON.stringify({
      id: guestCode,
      name: `${data.firstName} ${data.lastName}`,
      event: "Mariage Sandrine & Alain Duclot — 23 Jan 2027",
    });

    const qrCodeDataUrl = await QRCode.toDataURL(qrContent, {
      errorCorrectionLevel: "H",
      width: 300,
      margin: 2,
      color: {
        dark: "#86437E",
        light: "#FFF8F8",
      },
    });

    // Construct document conditionally so omitted email is never stored as "" or undefined key
    const guestDoc: {
      guestCode: string;
      guestType: "single" | "couple";
      firstName: string;
      lastName: string;
      email?: string;
      phone: string;
      attending: boolean;
      guestCount: number;
      dietaryReq: string;
      message?: string;
      tableNumber: string | null;
      qrCode: string;
    } = {
      guestCode,
      guestType: data.guestType,
      firstName: data.firstName,
      lastName: data.lastName,
      phone: normalizedPhone,
      attending: data.attending,
      guestCount,
      dietaryReq: data.dietaryReq.trim() || "Aucun",
      tableNumber: null,
      qrCode: qrCodeDataUrl,
    };

    if (normalizedEmail) {
      guestDoc.email = normalizedEmail;
    }
    if (data.message && data.message.trim().length > 0) {
      guestDoc.message = data.message.trim();
    }

    const guest = await Guest.create(guestDoc);

    return NextResponse.json(
      {
        success: true,
        guest: {
          id: guest._id,
          guestCode: guest.guestCode,
          guestType: guest.guestType,
          guestCount: guest.guestCount,
          firstName: guest.firstName,
          lastName: guest.lastName,
          attending: guest.attending,
          tableNumber: guest.tableNumber,
          qrCode: guest.qrCode,
        },
        message: data.attending
          ? "Votre présence a été confirmée ! À très bientôt."
          : "Votre réponse a bien été enregistrée. Merci.",
      },
      { status: 201 }
    );
  } catch (error) {
    if (isMongoDuplicateKeyError(error)) {
      const keyPattern = error.keyPattern;
      if (keyPattern && "email" in keyPattern) {
        return NextResponse.json(
          { error: "Cette adresse email a déjà été enregistrée." },
          { status: 409 }
        );
      }
      if (keyPattern && "phone" in keyPattern) {
        return NextResponse.json(
          { error: "Ce numéro de téléphone a déjà été enregistré." },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: "Cet invité a déjà été enregistré." },
        { status: 409 }
      );
    }

    console.error("[RSVP API Error]", error);
    return NextResponse.json(
      { error: "Erreur interne du serveur. Veuillez réessayer." },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    await connectToDatabase();
    const [stats] = await Guest.aggregate<{
      confirmedCount: number;
      totalExpectedGuests: number;
    }>([
      { $match: { attending: true } },
      {
        $group: {
          _id: null,
          confirmedCount: { $sum: 1 },
          totalExpectedGuests: { $sum: { $ifNull: ["$guestCount", 1] } },
        },
      },
    ]);

    return NextResponse.json({
      confirmedCount: stats?.confirmedCount ?? 0,
      totalExpectedGuests: stats?.totalExpectedGuests ?? 0,
    });
  } catch (error) {
    console.error("[RSVP GET Error]", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
