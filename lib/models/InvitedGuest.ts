import mongoose, { Schema, Document, Model } from "mongoose";

export interface IInvitedGuest extends Document {
  fullName: string;
  normalizedName: string;
  tokens: string[];
  invitationType: "single" | "couple";
  maxSeats: number;
  tableName: string;
  rsvpStatus: "pending" | "confirmed" | "declined";
  rsvpGuestId: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const InvitedGuestSchema = new Schema<IInvitedGuest>(
  {
    fullName: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true, trim: true, lowercase: true },
    tokens: { type: [String], required: true },
    invitationType: { type: String, enum: ["single", "couple"], required: true },
    maxSeats: { type: Number, required: true, min: 1, max: 10 },
    tableName: { type: String, required: true, trim: true },
    rsvpStatus: {
      type: String,
      enum: ["pending", "confirmed", "declined"],
      default: "pending",
    },
    rsvpGuestId: { type: Schema.Types.ObjectId, ref: "Guest", default: null },
  },
  { timestamps: true }
);

InvitedGuestSchema.index({ normalizedName: 1, tableName: 1 }, { unique: true });

const InvitedGuest: Model<IInvitedGuest> =
  mongoose.models.InvitedGuest ??
  mongoose.model<IInvitedGuest>("InvitedGuest", InvitedGuestSchema);

export default InvitedGuest;
