import { NextResponse } from "next/server";
import type mongoose from "mongoose";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { connectToDatabase } from "@/lib/mongodb";
import InvitedGuest from "@/lib/models/InvitedGuest";

interface RawInvitedGuestRecord {
  _id: mongoose.Types.ObjectId | string;
  fullName: string;
  invitationType: "single" | "couple";
  maxSeats: number;
  tableName: string;
  rsvpStatus?: "pending" | "confirmed" | "declined";
  rsvpGuestId?: mongoose.Types.ObjectId | string | null;
}

interface SerializedInvitedGuest {
  _id: string;
  fullName: string;
  invitationType: "single" | "couple";
  maxSeats: number;
  tableName: string;
  rsvpStatus: "pending" | "confirmed" | "declined";
  rsvpGuestId: string | null;
}

interface TableSummary {
  tableName: string;
  totalSeats: number;
  totalInvitations: number;
  confirmedSeats: number;
  pendingSeats: number;
  declinedSeats: number;
}

export async function GET() {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    await connectToDatabase();

    const rawInvited = await InvitedGuest.find({})
      .sort({ tableName: 1, fullName: 1 })
      .lean<RawInvitedGuestRecord[]>();

    const invited: SerializedInvitedGuest[] = rawInvited.map((item) => ({
      _id: String(item._id),
      fullName: item.fullName,
      invitationType: item.invitationType,
      maxSeats: item.maxSeats,
      tableName: item.tableName,
      rsvpStatus: item.rsvpStatus ?? "pending",
      rsvpGuestId: item.rsvpGuestId ? String(item.rsvpGuestId) : null,
    }));

    const tableMap = new Map<string, TableSummary>();
    let totalSeats = 0;
    let confirmedInvitations = 0;
    let declinedInvitations = 0;
    let pendingInvitations = 0;

    for (const item of invited) {
      let table = tableMap.get(item.tableName);
      if (!table) {
        table = {
          tableName: item.tableName,
          totalSeats: 0,
          totalInvitations: 0,
          confirmedSeats: 0,
          pendingSeats: 0,
          declinedSeats: 0,
        };
        tableMap.set(item.tableName, table);
      }

      table.totalSeats += item.maxSeats;
      table.totalInvitations += 1;
      totalSeats += item.maxSeats;

      if (item.rsvpStatus === "confirmed") {
        table.confirmedSeats += item.maxSeats;
        confirmedInvitations += 1;
      } else if (item.rsvpStatus === "declined") {
        table.declinedSeats += item.maxSeats;
        declinedInvitations += 1;
      } else {
        table.pendingSeats += item.maxSeats;
        pendingInvitations += 1;
      }
    }

    const tables = Array.from(tableMap.values()).sort((a, b) =>
      a.tableName.localeCompare(b.tableName, "fr")
    );

    const summary = {
      totalTables: tables.length,
      totalInvitations: invited.length,
      totalSeats,
      confirmedInvitations,
      declinedInvitations,
      pendingInvitations,
    };

    return NextResponse.json(
      { invited, tables, summary },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[Admin Invited GET Error]", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la récupération de la liste des invités." },
      { status: 500 }
    );
  }
}
