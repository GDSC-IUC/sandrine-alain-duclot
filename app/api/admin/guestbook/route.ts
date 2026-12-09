import { NextResponse } from "next/server";
import type mongoose from "mongoose";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { connectToDatabase } from "@/lib/mongodb";
import GuestbookEntry from "@/lib/models/GuestbookEntry";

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
