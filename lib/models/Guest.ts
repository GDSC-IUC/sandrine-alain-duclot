import mongoose, { Schema, Document, Model } from "mongoose";

export interface IGuest extends Document {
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
  invitedGuestId?: mongoose.Types.ObjectId | null;
  qrCode: string;
  checkedIn: boolean;
  checkedInAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const GuestSchema = new Schema<IGuest>(
  {
    guestCode: { type: String, required: true, unique: true },
    guestType: { type: String, enum: ["single", "couple"], default: "single" },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: false,
      unique: true,
      sparse: true,
      trim: true,
      lowercase: true,
      set: (value: string | null | undefined) =>
        typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined,
    },
    phone: { type: String, required: true, unique: true, trim: true },
    attending: { type: Boolean, required: true },
    guestCount: { type: Number, default: 1, min: 1, max: 10 },
    dietaryReq: { type: String, default: "Aucun" },
    message: { type: String, trim: true },
    tableNumber: { type: String, default: null, trim: true },
    invitedGuestId: { type: Schema.Types.ObjectId, ref: "InvitedGuest", default: null },
    qrCode: { type: String, required: true },
    checkedIn: { type: Boolean, default: false },
    checkedInAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const Guest: Model<IGuest> =
  mongoose.models.Guest ?? mongoose.model<IGuest>("Guest", GuestSchema);

export default Guest;
