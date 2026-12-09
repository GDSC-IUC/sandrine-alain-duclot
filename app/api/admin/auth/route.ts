import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  getAdminCookieOptions,
  isAdminAuthenticated,
  isAdminEnvConfigured,
  verifyAdminPassword,
} from "@/lib/admin-auth";

const LoginSchema = z.object({
  password: z.string().min(1, "Mot de passe requis."),
});

export async function GET() {
  try {
    const authenticated = await isAdminAuthenticated();
    const configured = isAdminEnvConfigured();

    return NextResponse.json(
      { authenticated, configured },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[Admin Auth GET Error]", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la vérification de session." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Corps de requête JSON invalide." },
        { status: 400 }
      );
    }

    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Mot de passe requis.", details: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    if (!isAdminEnvConfigured()) {
      return NextResponse.json(
        { error: "Configuration admin manquante sur le serveur (.env.local)." },
        { status: 503 }
      );
    }

    if (!verifyAdminPassword(parsed.data.password)) {
      return NextResponse.json(
        { error: "Mot de passe incorrect." },
        { status: 401 }
      );
    }

    const token = createAdminSessionToken();
    const cookieStore = await cookies();
    cookieStore.set(ADMIN_COOKIE_NAME, token, getAdminCookieOptions());

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Admin Auth POST Error]", error);
    return NextResponse.json(
      { error: "Erreur interne du serveur." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(ADMIN_COOKIE_NAME);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Admin Auth DELETE Error]", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la déconnexion." },
      { status: 500 }
    );
  }
}
