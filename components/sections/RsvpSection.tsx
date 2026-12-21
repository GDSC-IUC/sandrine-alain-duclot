"use client";

import { useState, useRef, useEffect, forwardRef } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import SectionWrapper from "@/components/shared/SectionWrapper";
import GlassCard from "@/components/ui/GlassCard";
import CalendarWidget from "@/components/ui/CalendarWidget";

const SAVED_PASS_STORAGE_KEY = "wedding_sandrine_alain_rsvp_pass_v1";

function normalizeSavedPass(value: unknown): RsvpResult | null {
  if (typeof value !== "object" || value === null) return null;
  const obj = value as Record<string, unknown>;
  if (
    typeof obj.guestCode !== "string" ||
    obj.guestCode.trim().length === 0 ||
    typeof obj.firstName !== "string" ||
    typeof obj.lastName !== "string" ||
    typeof obj.attending !== "boolean"
  ) {
    return null;
  }

  return {
    id: typeof obj.id === "string" && obj.id.length > 0 ? obj.id : obj.guestCode,
    guestCode: obj.guestCode,
    guestType: obj.guestType === "couple" ? "couple" : "single",
    guestCount:
      typeof obj.guestCount === "number" && Number.isFinite(obj.guestCount) && obj.guestCount >= 1
        ? obj.guestCount
        : 1,
    firstName: obj.firstName,
    lastName: obj.lastName,
    attending: obj.attending,
    tableNumber: typeof obj.tableNumber === "string" ? obj.tableNumber : null,
    qrCode: typeof obj.qrCode === "string" ? obj.qrCode : "",
  };
}

function savePassToStorage(guest: RsvpResult) {
  try {
    window.localStorage.setItem(SAVED_PASS_STORAGE_KEY, JSON.stringify(guest));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function removePassFromStorage() {
  try {
    window.localStorage.removeItem(SAVED_PASS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

const FormSchema = z.object({
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  coupleFamilyName: z.string().optional(),
  email: z
    .string()
    .trim()
    .pipe(z.union([z.literal(""), z.email("Email invalide")]))
    .optional(),
  phone: z.string().trim().min(8, "Numéro requis (min. 8 caractères)"),
  attending: z.enum(["true", "false"], {
    error: "Veuillez indiquer votre présence",
  }),
});

type FormData = z.infer<typeof FormSchema>;

interface RsvpResult {
  id: string;
  guestCode: string;
  guestType: "single" | "couple";
  guestCount: number;
  firstName: string;
  lastName: string;
  attending: boolean;
  tableNumber: string | null;
  qrCode: string;
}

interface AmbiguousChoice {
  id: string;
  fullName: string;
  alreadyResponded: boolean;
}

function formatChoiceLabel(fullName: string): string {
  return fullName
    .trim()
    .replace(/^m\s*&\s*mme\b\.?\s*/i, "M. & Mme ")
    .replace(/^m\.\s*&\s*mme\.?\s*/i, "M. & Mme ");
}

const CONFETTI_PIECES = Array.from({ length: 24 }, (_, i) => ({
  left: `${(i * 41 + 7) % 96}%`,
  color: ["#DB779B", "#D9A1D4", "#92A87E", "#FFF8F8", "#86437E"][i % 5],
  driftX: ((i % 7) - 3) * 30,
  duration: 2 + (i % 4) * 0.35,
  delay: (i % 5) * 0.1,
}));

// ── Confetti animation ──────────────────────────────────────
function Confetti({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-50">
      {CONFETTI_PIECES.map((piece, i) => (
        <motion.div
          key={i}
          className="absolute w-2 h-2 rounded-sm"
          style={{
            left: piece.left,
            top: "-10px",
            backgroundColor: piece.color,
          }}
          animate={{
            y: ["0%", "110%"],
            x: [piece.driftX],
            rotate: [0, 720],
            opacity: [1, 0.5, 0],
          }}
          transition={{
            duration: piece.duration,
            delay: piece.delay,
            ease: "easeIn",
          }}
        />
      ))}
    </div>
  );
}

export default function RsvpSection() {
  const [result, setResult] = useState<RsvpResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [passModalOpen, setPassModalOpen] = useState(false);
  const [guestType, setGuestType] = useState<"single" | "couple" | null>(null);
  const [downloadingPass, setDownloadingPass] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [ambiguousChoices, setAmbiguousChoices] = useState<AmbiguousChoice[] | null>(null);
  const [selectedInvitedId, setSelectedInvitedId] = useState<string | null>(null);
  const passExportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const restoreAndSyncPass = async () => {
      await Promise.resolve();
      if (cancelled) return;

      let saved: RsvpResult | null = null;
      try {
        const raw = window.localStorage.getItem(SAVED_PASS_STORAGE_KEY);
        if (raw) {
          saved = normalizeSavedPass(JSON.parse(raw));
        }
      } catch {
        return;
      }

      if (!saved || cancelled) return;

      setResult(saved);

      try {
        const res = await fetch(
          `/api/rsvp/pass?code=${encodeURIComponent(saved.guestCode)}`,
          { cache: "no-store", signal: controller.signal }
        );
        if (cancelled) return;

        if (res.status === 404) {
          removePassFromStorage();
          setResult(null);
          setPassModalOpen(false);
          return;
        }

        if (res.ok) {
          const json = (await res.json()) as {
            exists?: boolean;
            guest?: unknown;
          };
          const synced = normalizeSavedPass(json.guest);
          if (synced && !cancelled) {
            setResult(synced);
            savePassToStorage(synced);
          }
        }
      } catch {
        // Keep locally cached pass when offline or request is aborted
      }
    };

    void restoreAndSyncPass();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!passModalOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPassModalOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [passModalOpen]);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(FormSchema),
    defaultValues: {},
  });

  const attending = useWatch({ control, name: "attending" });

  const clearDisambiguation = () => {
    setAmbiguousChoices(null);
    setSelectedInvitedId(null);
  };

  const handleSelectGuestType = (type: "single" | "couple") => {
    setGuestType(type);
    setError(null);
    clearDisambiguation();
  };

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    setError(null);
    try {
      if (!guestType) {
        throw new Error("Veuillez choisir si vous participez seul(e) ou en couple.");
      }

      let finalFirstName = "";
      let finalLastName = "";

      if (guestType === "couple") {
        const familyName = (data.coupleFamilyName ?? "").trim();
        if (familyName.length < 2) {
          throw new Error("Veuillez renseigner le nom de famille (min. 2 caractères).");
        }
        finalFirstName = "M. & Mme.";
        finalLastName = familyName;
      } else {
        finalFirstName = (data.firstName ?? "").trim();
        finalLastName = (data.lastName ?? "").trim();
        if (finalFirstName.length < 2 || finalLastName.length < 2) {
          throw new Error("Veuillez renseigner votre prénom et votre nom (min. 2 caractères chacun).");
        }
      }

      const normalizedPhone = data.phone.replace(/[\s\-().]/g, "");
      if (normalizedPhone.length < 8) {
        throw new Error("Veuillez saisir un numéro de téléphone valide (min. 8 caractères).");
      }

      if (ambiguousChoices && ambiguousChoices.length > 0 && !selectedInvitedId) {
        const hasAvailableChoice = ambiguousChoices.some(
          (choice) => !choice.alreadyResponded
        );
        throw new Error(
          hasAvailableChoice
            ? "Veuillez sélectionner votre invitation dans la liste ci-dessus."
            : "Toutes les invitations portant ce nom ont déjà été confirmées. Contactez les mariés si besoin."
        );
      }

      const trimmedEmail = data.email?.trim() || "";
      const guestCount = guestType === "couple" ? 2 : 1;

      const res = await fetch("/api/rsvp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guestType,
          firstName: finalFirstName,
          lastName: finalLastName,
          selectedInvitedId: selectedInvitedId || undefined,
          email: trimmedEmail,
          phone: data.phone.trim(),
          attending: data.attending === "true",
          guestCount,
          dietaryReq: "Aucun",
        }),
      });
      const json = await res.json();
      if (
        res.status === 409 &&
        json.code === "AMBIGUOUS" &&
        Array.isArray(json.choices)
      ) {
        setAmbiguousChoices(json.choices as AmbiguousChoice[]);
        setSelectedInvitedId(null);
        setError(null);
        return;
      }
      if (!res.ok) throw new Error(json.error ?? "Erreur lors de l'enregistrement.");
      clearDisambiguation();
      setResult(json.guest);
      savePassToStorage(json.guest as RsvpResult);
      setPassModalOpen(true);
      setCardFlipped(false);
      setDownloadError(null);
      if (json.guest.attending) {
        setShowConfetti(true);
        setTimeout(() => setShowConfetti(false), 3000);
      }
    } catch (e: unknown) {
      setError((e as Error).message || "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPass = async () => {
    if (!result || !passExportRef.current) {
      setDownloadError("Le passe n'est pas prêt pour le téléchargement.");
      return;
    }

    setDownloadingPass(true);
    setDownloadError(null);

    try {
      if (typeof document !== "undefined" && "fonts" in document) {
        await document.fonts.ready;
      }
      const { default: html2canvas } = await import("html2canvas");
      const canvas = await html2canvas(passExportRef.current, {
        scale: 2,
        backgroundColor: "#FFF8F8",
        useCORS: true,
        logging: false,
      });

      const dataUrl = canvas.toDataURL("image/png");
      const safeSlug = result.lastName
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const shortCode = result.guestCode.slice(0, 8).toLowerCase();
      const link = document.createElement("a");
      link.download = `passe-mariage-${safeSlug || "invite"}-${shortCode}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      console.error("[Pass PNG Export Error]", err);
      setDownloadError(
        "Impossible de télécharger le passe automatiquement. Vous pouvez faire une capture d'écran de votre QR code."
      );
    } finally {
      setDownloadingPass(false);
    }
  };

  return (
    <SectionWrapper id="rsvp" gradient="blush">
      {/* Header */}
      <div className="text-center mb-12">
        <p className="font-sans text-label-sm text-primary uppercase tracking-[0.3em] mb-3">Confirmez votre présence</p>
        <h2 className="font-display text-4xl md:text-5xl font-bold text-plum mb-4">RSVP</h2>
        <div className="floral-divider"><span className="text-rose text-xl">❀</span></div>
        <p className="font-sans text-body-lg text-on-surface-variant max-w-xl mx-auto">
          Afin de nous permettre de préparer votre accueil et votre placement dans les meilleures conditions, nous vous remercions chaleureusement de bien vouloir confirmer votre présence dès que possible.
        </p>
      </div>

      <div className="mb-16">
        <CalendarWidget />
      </div>

      <div className="max-w-2xl mx-auto">
        <AnimatePresence mode="wait">
          {!result ? (
            <motion.div
              key="form"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -30 }}
            >
              <GlassCard className="p-8 md:p-10" floral>
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
                  {/* Guest Type Selector */}
                  <div>
                    <p className="font-sans text-label-sm text-on-surface-variant uppercase tracking-wider mb-4 text-center">
                      Vous participerez :
                    </p>
                    <div className="grid grid-cols-2 gap-4">
                      <button
                        type="button"
                        onClick={() => handleSelectGuestType("single")}
                        className={`flex flex-col items-center justify-center p-4 rounded-xl border transition-all duration-300 cursor-pointer ${
                          guestType === "single"
                            ? "bg-rose/10 border-rose text-plum shadow-inner"
                            : "border-outline-variant bg-transparent text-on-surface-variant hover:border-rose/50"
                        }`}
                      >
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mb-2">
                          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                          <circle cx="12" cy="7" r="4" />
                        </svg>
                        <span className="font-sans font-semibold text-sm">Seul(e)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectGuestType("couple")}
                        className={`flex flex-col items-center justify-center p-4 rounded-xl border transition-all duration-300 cursor-pointer ${
                          guestType === "couple"
                            ? "bg-rose/10 border-rose text-plum shadow-inner"
                            : "border-outline-variant bg-transparent text-on-surface-variant hover:border-rose/50"
                        }`}
                      >
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mb-2">
                          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                          <circle cx="9" cy="7" r="4" />
                          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                        </svg>
                        <span className="font-sans font-semibold text-sm">En Couple</span>
                      </button>
                    </div>
                  </div>

                  <AnimatePresence>
                    {guestType && (
                      <motion.div
                        key="form-fields"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        className="space-y-8 overflow-hidden"
                      >
                        {/* Name row */}
                        <div className="space-y-3 pt-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {guestType === "single" ? (
                              <>
                                <FormField label="Prénom" error={errors.firstName?.message}>
                                  <input
                                    {...register("firstName", { onChange: clearDisambiguation })}
                                    className="wedding-input"
                                    placeholder="Sandrine"
                                  />
                                </FormField>
                                <FormField label="Nom" error={errors.lastName?.message}>
                                  <input
                                    {...register("lastName", { onChange: clearDisambiguation })}
                                    className="wedding-input"
                                    placeholder="Duclot"
                                  />
                                </FormField>
                              </>
                            ) : (
                              <div className="md:col-span-2">
                                <FormField label="Nom du couple" error={errors.coupleFamilyName?.message}>
                                  <div className="relative flex items-center">
                                    <span className="absolute left-4 text-on-surface-variant font-sans text-sm pointer-events-none font-semibold">
                                      M. &amp; Mme.
                                    </span>
                                    <input
                                      {...register("coupleFamilyName", { onChange: clearDisambiguation })}
                                      className="wedding-input pl-[90px] w-full"
                                      placeholder="Tchoungo"
                                    />
                                  </div>
                                </FormField>
                              </div>
                            )}
                          </div>
                          <p className="font-sans text-xs text-on-surface-variant/85 italic leading-relaxed">
                            {guestType === "single"
                              ? "Saisissez vos prénom et nom tels qu'ils figurent sur votre invitation (au moins deux noms si vous portez un nom composé)."
                              : "Saisissez le nom de famille du couple (si plusieurs familles portent le même nom, vous pourrez choisir la vôtre à l'étape suivante)."}
                          </p>
                        </div>

                        {/* Phone / Email */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <FormField label="Téléphone" error={errors.phone?.message}>
                            <input {...register("phone")} className="wedding-input" placeholder="+237 6XX XXX XXX" />
                          </FormField>
                          <FormField label="Email (Optionnel)" error={errors.email?.message}>
                            <input {...register("email")} type="email" className="wedding-input" placeholder="vous@mail.com" />
                          </FormField>
                        </div>

                        {/* Attending */}
                        <div>
                          <p className="font-sans text-label-sm text-on-surface-variant uppercase tracking-wider mb-3">
                            Serez-vous présent(e)(s) ?
                          </p>
                          <div className="flex gap-4">
                            <label
                              className={`
                                flex-1 flex items-center justify-center gap-2 p-4 rounded-xl cursor-pointer border transition-all duration-200 font-sans text-sm
                                ${
                                  attending === "true"
                                    ? "border-rose bg-rose/10 text-plum font-semibold"
                                    : "border-outline-variant bg-transparent text-on-surface-variant hover:border-rose/50"
                                }
                              `}
                            >
                              <input {...register("attending")} type="radio" value="true" className="sr-only" />
                              <svg
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className={attending === "true" ? "text-rose" : "text-on-surface-variant"}
                              >
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                              Oui, avec joie !
                            </label>

                            <label
                              className={`
                                flex-1 flex items-center justify-center gap-2 p-4 rounded-xl cursor-pointer border transition-all duration-200 font-sans text-sm
                                ${
                                  attending === "false"
                                    ? "border-rose bg-rose/10 text-plum font-semibold"
                                    : "border-outline-variant bg-transparent text-on-surface-variant hover:border-rose/50"
                                }
                              `}
                            >
                              <input {...register("attending")} type="radio" value="false" className="sr-only" />
                              <svg
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className={attending === "false" ? "text-rose" : "text-on-surface-variant"}
                              >
                                <line x1="18" y1="6" x2="6" y2="18" />
                                <line x1="6" y1="6" x2="18" y2="18" />
                              </svg>
                              Ce sera sans {guestType === "single" ? "moi" : "nous"}
                            </label>
                          </div>
                          {errors.attending && <p className="text-error text-xs mt-1">{errors.attending.message}</p>}
                        </div>

                        {/* Disambiguation Selector */}
                        <AnimatePresence>
                          {ambiguousChoices && ambiguousChoices.length > 0 && (
                            <motion.div
                              key="disambiguation"
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -8 }}
                              transition={{ duration: 0.25 }}
                              role="radiogroup"
                              aria-label="Sélectionner votre invitation"
                              className="p-5 rounded-2xl border border-rose/35 shadow-sm space-y-3"
                              style={{
                                background:
                                  "linear-gradient(135deg, rgba(255,248,248,0.92) 0%, rgba(250,234,237,0.88) 60%, rgba(248,212,238,0.55) 100%)",
                              }}
                            >
                              <div className="flex items-start gap-2.5">
                                <span
                                  className="text-rose text-base leading-5 shrink-0"
                                  aria-hidden="true"
                                >
                                  ❀
                                </span>
                                <p className="font-sans text-sm font-semibold text-plum leading-snug">
                                  Plusieurs familles portent ce nom — sélectionnez votre invitation :
                                </p>
                              </div>

                              <div className="space-y-2.5">
                                {ambiguousChoices.map((choice) => {
                                  const isSelected = selectedInvitedId === choice.id;
                                  const isDisabled = choice.alreadyResponded;

                                  return (
                                    <button
                                      key={choice.id}
                                      type="button"
                                      role="radio"
                                      aria-checked={isSelected}
                                      disabled={isDisabled}
                                      onClick={() => {
                                        setSelectedInvitedId(choice.id);
                                        setError(null);
                                      }}
                                      className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border text-left transition-all duration-200 ${
                                        isDisabled
                                          ? "border-outline-variant/60 bg-white/40 text-on-surface-variant/60 cursor-not-allowed"
                                          : isSelected
                                          ? "border-rose bg-rose/10 text-plum shadow-sm cursor-pointer ring-1 ring-rose/40"
                                          : "border-lilac/40 bg-white/75 text-plum hover:border-rose/60 hover:bg-white cursor-pointer"
                                      }`}
                                    >
                                      <span className="font-sans text-sm font-semibold leading-snug break-words">
                                        {formatChoiceLabel(choice.fullName)}
                                      </span>

                                      {isDisabled ? (
                                        <span className="shrink-0 font-sans text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-outline-variant/40 text-on-surface-variant">
                                          Déjà confirmé
                                        </span>
                                      ) : (
                                        <span
                                          className={`shrink-0 w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                                            isSelected
                                              ? "border-rose bg-rose text-white"
                                              : "border-lilac/70 bg-white"
                                          }`}
                                          aria-hidden="true"
                                        >
                                          {isSelected && (
                                            <svg
                                              width="12"
                                              height="12"
                                              viewBox="0 0 24 24"
                                              fill="none"
                                              stroke="currentColor"
                                              strokeWidth="3"
                                              strokeLinecap="round"
                                              strokeLinejoin="round"
                                            >
                                              <polyline points="20 6 9 17 4 12" />
                                            </svg>
                                          )}
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>

                        {/* Error */}
                        {error && (
                          <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="p-4 rounded-xl bg-error/10 border border-error/20 text-error font-sans text-sm"
                          >
                            ⚠️ {error}
                          </motion.div>
                        )}

                        {/* Submit */}
                        <button type="submit" disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2 text-base py-4 mt-6">
                          {loading ? (
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="animate-spin">
                              <line x1="12" y1="2" x2="12" y2="6" />
                              <line x1="12" y1="18" x2="12" y2="22" />
                              <line x1="4.93" y1="4.93" x2="7.76" y2="7.76" />
                              <line x1="16.24" y1="16.24" x2="19.07" y2="19.07" />
                              <line x1="2" y1="12" x2="6" y2="12" />
                              <line x1="18" y1="12" x2="22" y2="12" />
                              <line x1="4.93" y1="19.07" x2="7.76" y2="16.24" />
                              <line x1="16.24" y1="7.76" x2="19.07" y2="4.93" />
                            </svg>
                          ) : (
                            <>
                              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <line x1="22" y1="2" x2="11" y2="13" />
                                <polygon points="22 2 15 22 11 13 2 9 22 2" />
                              </svg>
                              {ambiguousChoices && ambiguousChoices.length > 0 && selectedInvitedId
                                ? "Confirmer cette invitation"
                                : "Envoyer ma réponse"}
                            </>
                          )}
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </form>
              </GlassCard>
            </motion.div>
          ) : (
            <motion.div
              key="pass"
              initial={{ opacity: 0, scale: 0.85, rotateY: -30 }}
              animate={{ opacity: 1, scale: 1, rotateY: 0 }}
              transition={{ duration: 0.75, ease: [0.34, 1.56, 0.64, 1] }}
              className="relative"
            >
              <Confetti active={showConfetti} />
              {!passModalOpen && (
                <div className="mb-5 flex justify-center">
                  <span
                    className="inline-flex items-center justify-center rounded-full border px-4 py-1.5 text-center font-sans text-xs font-medium leading-snug"
                    style={{
                      backgroundColor: "rgba(146, 168, 126, 0.16)",
                      borderColor: "rgba(146, 168, 126, 0.45)",
                      color: "#4F633F",
                    }}
                  >
                    ✓ Confirmation enregistrée sur cet appareil — vous pouvez retélécharger votre passe à tout moment.
                  </span>
                </div>
              )}
              <DigitalPass
                guest={result}
                flipped={cardFlipped}
                onFlip={() => {
                  if (result.attending) setCardFlipped((prev) => !prev);
                }}
              />

              {result.attending ? (
                <div className="mt-5 flex flex-col items-center gap-4">
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.8 }}
                    className="text-center font-sans text-sm text-on-surface-variant"
                  >
                    {cardFlipped
                      ? "✨ Cliquez sur la carte pour revenir au recto"
                      : "✨ Cliquez sur la carte pour voir votre QR code"}
                  </motion.p>

                  <button
                    type="button"
                    onClick={handleDownloadPass}
                    disabled={downloadingPass}
                    className="btn-primary text-sm px-6 py-3 flex items-center justify-center gap-2"
                  >
                    {downloadingPass ? (
                      <>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="animate-spin">
                          <line x1="12" y1="2" x2="12" y2="6" />
                          <line x1="12" y1="18" x2="12" y2="22" />
                          <line x1="4.93" y1="4.93" x2="7.76" y2="7.76" />
                          <line x1="16.24" y1="16.24" x2="19.07" y2="19.07" />
                          <line x1="2" y1="12" x2="6" y2="12" />
                          <line x1="18" y1="12" x2="22" y2="12" />
                          <line x1="4.93" y1="19.07" x2="7.76" y2="16.24" />
                          <line x1="16.24" y1="7.76" x2="19.07" y2="4.93" />
                        </svg>
                        Préparation du passe...
                      </>
                    ) : (
                      <>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                          <polyline points="7 10 12 15 17 10" />
                          <line x1="12" y1="15" x2="12" y2="3" />
                        </svg>
                        Télécharger mon passe (PNG)
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setPassModalOpen(true)}
                    className="btn-secondary text-sm px-6 py-2.5 flex items-center justify-center gap-2"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="15 3 21 3 21 9" />
                      <polyline points="9 21 3 21 3 15" />
                      <line x1="21" y1="3" x2="14" y2="10" />
                      <line x1="3" y1="21" x2="10" y2="14" />
                    </svg>
                    Afficher mon passe en plein écran
                  </button>

                  {downloadError && (
                    <p className="text-center text-error font-sans text-xs max-w-sm">
                      ⚠️ {downloadError}
                    </p>
                  )}
                </div>
              ) : (
                <div className="mt-5 flex flex-col items-center gap-4">
                  <p className="text-center font-sans text-sm text-on-surface-variant max-w-md mx-auto">
                    Votre réponse a bien été enregistrée. Merci de nous avoir prévenus — vous nous manquerez le 23 janvier 2027.
                  </p>
                  <button
                    type="button"
                    onClick={() => setPassModalOpen(true)}
                    className="btn-secondary text-sm px-6 py-2.5 flex items-center justify-center gap-2"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="15 3 21 3 21 9" />
                      <polyline points="9 21 3 21 3 15" />
                      <line x1="21" y1="3" x2="14" y2="10" />
                      <line x1="3" y1="21" x2="10" y2="14" />
                    </svg>
                    Afficher mon passe en plein écran
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Dedicated off-screen flat printable pass for html2canvas (explicit hex/rgba only) */}
      {result && result.attending && <PrintablePass ref={passExportRef} guest={result} />}

      {/* Full-Screen Blocking Pass Overlay Modal */}
      {typeof document !== "undefined" &&
        result &&
        createPortal(
          <AnimatePresence>
            {passModalOpen && (
              <motion.div
                key="rsvp-pass-modal-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="fixed inset-0 z-[1100] bg-[#22191C]/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
              >
                <motion.div
                  key="rsvp-pass-modal-card"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="rsvp-pass-modal-title"
                  initial={{ opacity: 0, scale: 0.92, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.94, y: 16 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="max-w-lg w-full my-auto relative rounded-3xl p-6 sm:p-8 bg-[#FFF8F8] border border-lilac/60 shadow-2xl"
                >
                  <div className="pointer-events-none absolute inset-0 rounded-3xl overflow-hidden">
                    <Confetti active={showConfetti} />
                  </div>

                  <button
                    type="button"
                    onClick={() => setPassModalOpen(false)}
                    aria-label="Fermer et continuer sur le site"
                    className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-white/85 border border-lilac/50 text-plum hover:bg-rose/10 hover:border-rose/60 transition-colors flex items-center justify-center cursor-pointer"
                  >
                    ✕
                  </button>

                  <div className="text-center mb-6 pr-8 pl-8 relative z-10">
                    <p className="font-sans text-label-sm text-primary uppercase tracking-[0.22em] mb-1.5">
                      Confirmation enregistrée !
                    </p>
                    <h3
                      id="rsvp-pass-modal-title"
                      className="font-display text-2xl sm:text-3xl font-bold text-plum leading-tight"
                    >
                      Merci pour votre réponse
                    </h3>
                  </div>

                  <div className="relative z-10">
                    <DigitalPass
                      guest={result}
                      flipped={cardFlipped}
                      onFlip={() => {
                        if (result.attending) setCardFlipped((prev) => !prev);
                      }}
                    />

                    {result.attending ? (
                      <div className="mt-5 flex flex-col items-center gap-3.5">
                        <p className="text-center font-sans text-sm text-on-surface-variant">
                          {cardFlipped
                            ? "✨ Cliquez sur la carte pour revenir au recto"
                            : "✨ Cliquez sur la carte pour voir votre QR code"}
                        </p>

                        <button
                          type="button"
                          onClick={handleDownloadPass}
                          disabled={downloadingPass}
                          className="btn-primary w-full sm:w-auto text-sm px-6 py-3 flex items-center justify-center gap-2"
                        >
                          {downloadingPass ? (
                            <>
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="animate-spin">
                                <line x1="12" y1="2" x2="12" y2="6" />
                                <line x1="12" y1="18" x2="12" y2="22" />
                                <line x1="4.93" y1="4.93" x2="7.76" y2="7.76" />
                                <line x1="16.24" y1="16.24" x2="19.07" y2="19.07" />
                                <line x1="2" y1="12" x2="6" y2="12" />
                                <line x1="18" y1="12" x2="22" y2="12" />
                                <line x1="4.93" y1="19.07" x2="7.76" y2="16.24" />
                                <line x1="16.24" y1="7.76" x2="19.07" y2="4.93" />
                              </svg>
                              Préparation du passe...
                            </>
                          ) : (
                            <>
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                <polyline points="7 10 12 15 17 10" />
                                <line x1="12" y1="15" x2="12" y2="3" />
                              </svg>
                              Télécharger mon passe (PNG)
                            </>
                          )}
                        </button>

                        {downloadError && (
                          <p className="text-center text-error font-sans text-xs max-w-sm">
                            ⚠️ {downloadError}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-center font-sans text-sm text-on-surface-variant mt-5 max-w-md mx-auto">
                        Votre réponse a bien été enregistrée. Merci de nous avoir prévenus — vous nous manquerez le 23 janvier 2027.
                      </p>
                    )}

                    <div className="mt-5 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setPassModalOpen(false)}
                        className="btn-secondary w-full sm:w-auto text-sm px-6 py-2.5 flex items-center justify-center"
                      >
                        Continuer la visite du site
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </SectionWrapper>
  );
}

function FormField({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="relative">
      <label className="wedding-input-label font-sans text-label-sm text-on-surface-variant uppercase tracking-wider text-xs">
        {label}
      </label>
      {children}
      {error && <p className="text-error text-xs mt-1">{error}</p>}
    </div>
  );
}

function DigitalPass({ guest, flipped, onFlip }: { guest: RsvpResult; flipped: boolean; onFlip: () => void }) {
  const shortCode = guest.guestCode.slice(0, 8).toUpperCase();

  return (
    <div
      className={`pass-card w-full max-w-sm mx-auto h-72 ${guest.attending ? "cursor-pointer" : ""} ${
        guest.attending && flipped ? "flipped" : ""
      }`}
      onClick={guest.attending ? onFlip : undefined}
      role={guest.attending ? "button" : undefined}
      tabIndex={guest.attending ? 0 : undefined}
      aria-label={guest.attending ? "Retourner la carte pour afficher le QR code" : undefined}
      onKeyDown={
        guest.attending
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onFlip();
              }
            }
          : undefined
      }
    >
      <div className="pass-card-inner h-full">
        {/* FRONT */}
        <div className="pass-card-front h-full">
          <div
            className="h-full rounded-2xl overflow-hidden p-7 flex flex-col justify-between relative"
            style={{
              background: "linear-gradient(135deg, #FFF8F8 0%, #FAEAED 55%, #F8D4EE 100%)",
              border: "1px solid rgba(255,255,255,0.85)",
              boxShadow: "0 25px 80px rgba(134,67,126,0.2)",
            }}
          >
            {/* Top decoration */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="font-sans text-label-sm text-primary uppercase tracking-widest">Invitation Officielle</p>
                {guest.attending && (
                  <span className="font-mono text-[10px] tracking-widest text-plum/70 bg-white/70 px-2 py-0.5 rounded-full border border-lilac/40">
                    #{shortCode}
                  </span>
                )}
              </div>
              <h3 className="font-display text-2xl font-bold text-gradient-plum mt-1 line-clamp-2 leading-tight">
                {guest.firstName} {guest.lastName}
              </h3>
            </div>

            <div className="text-center my-2">
              <p className="font-display text-rose text-base italic">&quot;Les Gardiens d&apos;une Promesse&quot;</p>
              <p className="font-sans text-xs text-plum mt-1">Sandrine &amp; Alain Duclot</p>
              <p className="font-sans text-[10px] text-on-surface-variant mt-1 uppercase tracking-wider">
                23 Janvier 2027 · Bafoussam, Cameroun
              </p>
            </div>

            <div className="flex justify-between items-end gap-4">
              <div className="min-w-0 flex-1">
                <p className="font-sans text-[10px] text-on-surface-variant uppercase tracking-wider">Table</p>
                <p className="font-display text-base sm:text-lg font-bold text-plum leading-tight break-words">
                  {guest.tableNumber ?? "À confirmer"}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-sans text-[10px] text-on-surface-variant uppercase tracking-wider">Accès</p>
                <p className="font-sans text-xs font-semibold" style={{ color: guest.attending ? "#738A5F" : "#ba1a1a" }}>
                  {guest.attending ? "✓ Confirmé" : "Absent(e)"}
                </p>
              </div>
            </div>

            {/* Decorative line */}
            <div
              className="absolute bottom-0 left-0 right-0 h-1 rounded-b-2xl"
              style={{ background: "linear-gradient(90deg, #DB779B, #D9A1D4, #86437E)" }}
            />
          </div>
        </div>

        {/* BACK — QR Code (only shown when attending) */}
        {guest.attending && (
          <div className="pass-card-back h-full">
            <div
              className="h-full rounded-2xl overflow-hidden p-6 flex flex-col items-center justify-center gap-3 relative"
              style={{
                background: "linear-gradient(135deg, #86437E 0%, #984063 50%, #DB779B 100%)",
                boxShadow: "0 25px 80px rgba(134,67,126,0.3)",
              }}
            >
              <p className="font-sans text-label-sm uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.85)" }}>
                Votre Passe d&apos;Accès
              </p>
              {guest.qrCode && (
                <div className="p-2.5 bg-white rounded-xl">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={guest.qrCode} alt="QR Code" className="w-36 h-36 rounded-lg" />
                </div>
              )}
              <div className="text-center">
                <p className="font-mono text-xs tracking-widest font-semibold" style={{ color: "#FFF8F8" }}>
                  CODE : {shortCode}
                </p>
                <p className="font-sans text-[11px] mt-0.5" style={{ color: "rgba(255,255,255,0.8)" }}>
                  Présentez ce QR code à l&apos;entrée
                </p>
              </div>
              <div
                className="absolute bottom-0 left-0 right-0 h-[4px] rounded-b-2xl"
                style={{ background: "linear-gradient(90deg, #FFF8F8, rgba(255,248,248,0.4), #FFF8F8)" }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const PrintablePass = forwardRef<HTMLDivElement, { guest: RsvpResult }>(function PrintablePass(
  { guest },
  ref
) {
  const shortCode = guest.guestCode.slice(0, 8).toUpperCase();

  return (
    <div
      ref={ref}
      aria-hidden="true"
      style={{
        position: "fixed",
        left: "-9999px",
        top: 0,
        width: "680px",
        padding: "28px",
        backgroundColor: "#FFF8F8",
        color: "#22191C",
        fontFamily: "'DM Sans', Arial, sans-serif",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          borderRadius: "20px",
          border: "1.5px solid #D9A1D4",
          background: "linear-gradient(135deg, #FFF8F8 0%, #FAEAED 55%, #F7D9EE 100%)",
          padding: "28px 32px",
          position: "relative",
          overflow: "hidden",
          boxSizing: "border-box",
        }}
      >
        {/* Top bar */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "6px",
            background: "linear-gradient(90deg, #DB779B, #D9A1D4, #86437E)",
          }}
        />

        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: "20px", paddingTop: "6px" }}>
          <p
            style={{
              margin: 0,
              fontSize: "11px",
              fontWeight: 600,
              letterSpacing: "0.22em",
              textTransform: "uppercase",
              color: "#984063",
            }}
          >
            Invitation Officielle — Les Gardiens d&apos;une Promesse
          </p>
          <h2
            style={{
              margin: "8px 0 4px",
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: "30px",
              fontWeight: 700,
              color: "#86437E",
              lineHeight: 1.2,
            }}
          >
            Sandrine &amp; Alain Duclot
          </h2>
          <p
            style={{
              margin: 0,
              fontSize: "12px",
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "#534247",
            }}
          >
            23 Janvier 2027 · Bafoussam, Cameroun
          </p>
        </div>

        {/* Divider */}
        <div
          style={{
            height: "1px",
            backgroundColor: "rgba(134, 67, 126, 0.2)",
            marginBottom: "22px",
          }}
        />

        {/* Body */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "24px",
          }}
        >
          {/* Guest info */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <p
              style={{
                margin: "0 0 4px",
                fontSize: "11px",
                textTransform: "uppercase",
                letterSpacing: "0.14em",
                color: "#534247",
                fontWeight: 600,
              }}
            >
              Invité(e)
            </p>
            <p
              style={{
                margin: "0 0 16px",
                fontFamily: "'Playfair Display', Georgia, serif",
                fontSize: "24px",
                fontWeight: 700,
                color: "#22191C",
                lineHeight: 1.25,
                wordBreak: "break-word",
              }}
            >
              {guest.firstName} {guest.lastName}
            </p>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "flex-start",
                gap: "12px 20px",
                marginBottom: "16px",
              }}
            >
              <div style={{ flexShrink: 0 }}>
                <p
                  style={{
                    margin: "0 0 2px",
                    fontSize: "10px",
                    textTransform: "uppercase",
                    letterSpacing: "0.12em",
                    color: "#534247",
                  }}
                >
                  Statut
                </p>
                <p
                  style={{
                    margin: 0,
                    fontSize: "14px",
                    fontWeight: 700,
                    color: guest.attending ? "#556B43" : "#BA1A1A",
                    whiteSpace: "nowrap",
                  }}
                >
                  {guest.attending ? "✓ Confirmé(e)" : "Absent(e)"}
                </p>
              </div>

              <div style={{ minWidth: 0, flexShrink: 1 }}>
                <p
                  style={{
                    margin: "0 0 2px",
                    fontSize: "10px",
                    textTransform: "uppercase",
                    letterSpacing: "0.12em",
                    color: "#534247",
                  }}
                >
                  Table
                </p>
                <p
                  style={{
                    margin: 0,
                    fontSize: "14px",
                    fontWeight: 700,
                    color: "#86437E",
                    lineHeight: 1.25,
                    wordBreak: "break-word",
                  }}
                >
                  {guest.tableNumber ?? "À confirmer"}
                </p>
              </div>

              <div style={{ flexShrink: 0 }}>
                <p
                  style={{
                    margin: "0 0 2px",
                    fontSize: "10px",
                    textTransform: "uppercase",
                    letterSpacing: "0.12em",
                    color: "#534247",
                  }}
                >
                  Places
                </p>
                <p
                  style={{
                    margin: 0,
                    fontSize: "14px",
                    fontWeight: 700,
                    color: "#22191C",
                    whiteSpace: "nowrap",
                  }}
                >
                  {guest.guestCount}
                </p>
              </div>
            </div>

            <div
              style={{
                display: "inline-block",
                padding: "6px 12px",
                borderRadius: "9999px",
                backgroundColor: "rgba(134, 67, 126, 0.08)",
                border: "1px solid rgba(134, 67, 126, 0.25)",
                fontSize: "12px",
                fontWeight: 600,
                letterSpacing: "0.1em",
                color: "#86437E",
              }}
            >
              CODE : {shortCode}
            </div>
          </div>

          {/* QR Code */}
          {guest.qrCode && (
            <div
              style={{
                backgroundColor: "#FFFFFF",
                padding: "12px",
                borderRadius: "14px",
                border: "1px solid rgba(217, 161, 212, 0.7)",
                textAlign: "center",
                flexShrink: 0,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={guest.qrCode}
                alt="QR Code"
                width={152}
                height={152}
                style={{ display: "block", width: "152px", height: "152px" }}
              />
              <p
                style={{
                  margin: "6px 0 0",
                  fontSize: "10px",
                  color: "#534247",
                  letterSpacing: "0.06em",
                }}
              >
                À présenter à l&apos;entrée
              </p>
            </div>
          )}
        </div>

        {/* Bottom bar */}
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: "6px",
            background: "linear-gradient(90deg, #86437E, #DB779B, #D9A1D4)",
          }}
        />
      </div>
    </div>
  );
});
