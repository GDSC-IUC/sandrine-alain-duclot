import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { connectToDatabase } from "@/lib/mongodb";
import GuestbookEntry from "@/lib/models/GuestbookEntry";

const BulkDeleteGuestbookSchema = z.union([
  z.strictObject({
    deleteAll: z.literal(true),
  }),
  z.strictObject({
    ids: z
      .array(z.string().trim().min(1, "Un ou plusieurs identifiants sont invalides."))
      .min(1, "Sélectionnez au moins un message.")
      .max(500, "Vous ne pouvez pas supprimer plus de 500 messages à la fois."),
  }),
]);

interface RawGuestbookRecord {
  _id: mongoose.Types.ObjectId | string;
  authorName: string;
  message: string;
  createdAt: Date | string;
}

export async function GET() {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    await connectToDatabase();

    const entries = await GuestbookEntry.find({})
      .sort({ createdAt: -1 })
      .lean<RawGuestbookRecord[]>();

    return NextResponse.json(
      {
        entries: entries.map((e) => ({
          _id: String(e._id),
          authorName: e.authorName,
          message: e.message,
          createdAt: new Date(e.createdAt).toISOString(),
        })),
        total: entries.length,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[Admin Guestbook GET Error]", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la récupération du livre d'or." },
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

    const parsed = BulkDeleteGuestbookSchema.safeParse(body);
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
      const result = await GuestbookEntry.deleteMany({});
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
    const result = await GuestbookEntry.deleteMany({
      _id: { $in: uniqueIds },
    });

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
    console.error("[Admin Guestbook Bulk DELETE Error]", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la suppression des messages." },
      { status: 500 }
    );
  }
}
