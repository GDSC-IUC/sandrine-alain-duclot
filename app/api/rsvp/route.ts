import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import Guest from "@/lib/models/Guest";
import InvitedGuest from "@/lib/models/InvitedGuest";
import {
  doesInputMatchCandidate,
  matchInvitedGuest,
} from "@/lib/guest-matching";
import QRCode from "qrcode";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";

const ALREADY_CONFIRMED_MESSAGE =
  "Cette invitation a déjà été confirmée. Une seule confirmation par personne/couple est autorisée. Pour retélécharger votre passe, ouvrez le site depuis le navigateur utilisé lors de votre confirmation, ou contactez les mariés.";

const RsvpSchema = z.object({
  guestType: z.enum(["single", "couple"]).default("single"),
  firstName: z.string().trim().min(1, "Prénom requis"),
  lastName: z.string().trim().min(1, "Nom requis"),
  selectedInvitedId: z.string().trim().optional(),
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

function formatCoupleDisplayName(fullName: string): string {
  const withoutHonorific = fullName
    .trim()
    .replace(
      /^(?:m\.?\s*(?:&|et)\s*mme\.?|mr\.?\s*(?:&|et)\s*mme\.?|m&mme|couple|famille)\s+/i,
      ""
    )
    .trim();

  if (!withoutHonorific) {
    return fullName.trim();
  }

  return withoutHonorific
    .toLowerCase()
    .replace(
      /(^|[\s\-’'])([a-zà-öø-ÿ])/g,
      (_, sep: string, ch: string) => sep + ch.toUpperCase()
    );
}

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

    let guestCount = data.guestCount ?? (data.guestType === "couple" ? 2 : 1);
    let assignedTable: string | null = null;
    let invitedGuestId: mongoose.Types.ObjectId | null = null;
    let displayLastName = data.lastName;

    await connectToDatabase();

    // Match against pre-registered guest roster when seeded
    const roster = await InvitedGuest.find({}).lean();
    if (roster.length > 0) {
      const rawNameInput =
        data.guestType === "couple"
          ? data.lastName
          : `${data.firstName} ${data.lastName}`;
      const selectedId =
        data.selectedInvitedId && data.selectedInvitedId.length > 0
          ? data.selectedInvitedId
          : undefined;

      let matchedInvited: (typeof roster)[number];

      if (selectedId) {
        if (
          !/^[0-9a-fA-F]{24}$/.test(selectedId) ||
          !mongoose.Types.ObjectId.isValid(selectedId)
        ) {
          return NextResponse.json(
            { error: "Identifiant d'invitation invalide." },
            { status: 400 }
          );
        }

        const normalizedSelectedId = selectedId.toLowerCase();
        const chosen = roster.find(
          (entry) => String(entry._id).toLowerCase() === normalizedSelectedId
        );
        if (!chosen) {
          return NextResponse.json(
            { error: "Invitation introuvable dans la liste des invités." },
            { status: 404 }
          );
        }

        if (!doesInputMatchCandidate(rawNameInput, chosen, data.guestType)) {
          return NextResponse.json(
            { error: "La sélection ne correspond pas au nom saisi." },
            { status: 400 }
          );
        }

        if (data.guestType === "couple" && chosen.invitationType === "single") {
          return NextResponse.json(
            {
              error:
                "Cette invitation est enregistrée pour une personne seule. Veuillez sélectionner « Seul(e) » pour confirmer votre présence.",
            },
            { status: 403 }
          );
        }

        const candidateMatch = matchInvitedGuest(
          roster,
          rawNameInput,
          data.guestType
        );
        const isAllowedCandidate =
          (candidateMatch.outcome === "ambiguous" &&
            candidateMatch.matches.some(
              (m) => String(m._id).toLowerCase() === normalizedSelectedId
            )) ||
          ((candidateMatch.outcome === "matched" ||
            candidateMatch.outcome === "already_responded") &&
            String(candidateMatch.invited._id).toLowerCase() ===
              normalizedSelectedId);

        if (!isAllowedCandidate) {
          return NextResponse.json(
            { error: "La sélection ne correspond pas au nom saisi." },
            { status: 400 }
          );
        }

        if (chosen.rsvpGuestId != null || chosen.rsvpStatus !== "pending") {
          return NextResponse.json(
            {
              error: ALREADY_CONFIRMED_MESSAGE,
            },
            { status: 409 }
          );
        }

        matchedInvited = chosen;

        if (data.guestType === "couple") {
          const formattedCoupleName = formatCoupleDisplayName(chosen.fullName);
          if (formattedCoupleName.length > data.lastName.trim().length) {
            displayLastName = formattedCoupleName;
          }
        }
      } else {
        const match = matchInvitedGuest(roster, rawNameInput, data.guestType);

        if (match.outcome === "single_as_couple_blocked") {
          return NextResponse.json(
            {
              error:
                "Cette invitation est enregistrée pour une personne seule. Veuillez sélectionner « Seul(e) » pour confirmer votre présence.",
            },
            { status: 403 }
          );
        }

        if (match.outcome === "already_responded") {
          return NextResponse.json(
            {
              error: ALREADY_CONFIRMED_MESSAGE,
            },
            { status: 409 }
          );
        }

        if (match.outcome === "ambiguous") {
          const choices = [...match.matches]
            .sort((a, b) => a.fullName.localeCompare(b.fullName, "fr"))
            .map((candidate) => ({
              id: String(candidate._id),
              fullName: candidate.fullName,
              alreadyResponded:
                candidate.rsvpGuestId != null ||
                candidate.rsvpStatus !== "pending",
            }));

          return NextResponse.json(
            {
              code: "AMBIGUOUS",
              error:
                "Plusieurs invitations portent ce nom. Veuillez sélectionner la vôtre ci-dessous :",
              choices,
            },
            { status: 409 }
          );
        }

        if (match.outcome === "not_found") {
          return NextResponse.json(
            {
              error:
                "Nous n'avons pas retrouvé votre nom dans la liste des invités. Vérifiez l'orthographe (ou saisissez votre nom complet), ou contactez les mariés.",
            },
            { status: 404 }
          );
        }

        matchedInvited = match.invited;
      }

      assignedTable = matchedInvited.tableName;
      invitedGuestId = matchedInvited._id as mongoose.Types.ObjectId;
      guestCount =
        data.guestType === "couple" ? Math.min(2, matchedInvited.maxSeats) : 1;
    }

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
    const qrPayload: {
      id: string;
      name: string;
      table?: string;
      event: string;
    } = {
      id: guestCode,
      name: `${data.firstName} ${displayLastName}`,
      event: "Mariage Sandrine & Alain Duclot — 23 Jan 2027",
    };
    if (assignedTable) {
      qrPayload.table = assignedTable;
    }
    const qrContent = JSON.stringify(qrPayload);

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
      invitedGuestId: mongoose.Types.ObjectId | null;
      qrCode: string;
    } = {
      guestCode,
      guestType: data.guestType,
      firstName: data.firstName,
      lastName: displayLastName,
      phone: normalizedPhone,
      attending: data.attending,
      guestCount,
      dietaryReq: data.dietaryReq.trim() || "Aucun",
      tableNumber: assignedTable,
      invitedGuestId,
      qrCode: qrCodeDataUrl,
    };

    if (normalizedEmail) {
      guestDoc.email = normalizedEmail;
    }
    if (data.message && data.message.trim().length > 0) {
      guestDoc.message = data.message.trim();
    }

    const guest = await Guest.create(guestDoc);

    if (invitedGuestId) {
      const claimed = await InvitedGuest.findOneAndUpdate(
        { _id: invitedGuestId, rsvpGuestId: null },
        {
          $set: {
            rsvpGuestId: guest._id,
            rsvpStatus: data.attending ? "confirmed" : "declined",
          },
        },
        { returnDocument: "after" }
      );

      if (!claimed) {
        await Guest.findByIdAndDelete(guest._id);
        return NextResponse.json(
          { error: ALREADY_CONFIRMED_MESSAGE },
          { status: 409 }
        );
      }
    }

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
