import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { connectToDatabase } from "@/lib/mongodb";
import GuestbookEntry from "@/lib/models/GuestbookEntry";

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
        { error: "Identifiant de message invalide." },
        { status: 400 }
      );
    }

    await connectToDatabase();

    const deletedEntry = await GuestbookEntry.findByIdAndDelete(id).lean();
    if (!deletedEntry) {
      return NextResponse.json(
        { error: "Message introuvable." },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Admin Guestbook DELETE Error]", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la suppression du message." },
      { status: 500 }
    );
  }
}
