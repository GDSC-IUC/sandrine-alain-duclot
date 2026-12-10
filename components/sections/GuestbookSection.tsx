"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import SectionWrapper from "@/components/shared/SectionWrapper";
import GlassCard from "@/components/ui/GlassCard";

// ─── Types ────────────────────────────────────────────────────
interface Entry {
  id?: string;
  _id?: string;
  authorName: string;
  message: string;
  createdAt: string;
}

const FormSchema = z.object({
  authorName: z.string().trim().min(2, "Nom requis"),
  message: z.string().trim().min(5, "Message trop court").max(500, "Max 500 caractères"),
});
type FormData = z.infer<typeof FormSchema>;

// ─── SVG Icons ────────────────────────────────────────────────
const IconBook = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
  </svg>
);

const IconGift = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 12 20 22 4 22 4 12" />
    <rect x="2" y="7" width="20" height="5" />
    <line x1="12" y1="22" x2="12" y2="7" />
    <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
    <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
  </svg>
);

const IconGiftLarge = () => (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 12 20 22 4 22 4 12" />
    <rect x="2" y="7" width="20" height="5" />
    <line x1="12" y1="22" x2="12" y2="7" />
    <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
    <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
  </svg>
);

const IconPen = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z" />
    <line x1="16" y1="8" x2="2" y2="22" />
    <line x1="17.5" y1="15" x2="9" y2="15" />
  </svg>
);

const IconLoader = () => (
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
);

const IconChevronDown = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

const IconNoteEmpty = () => (
  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-on-surface-variant opacity-40">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
    <polyline points="10 9 9 9 8 9" />
  </svg>
);

// ─── Helper ───────────────────────────────────────────────────
async function requestGuestbookEntries(
  all: boolean
): Promise<{ entries: Entry[]; total: number }> {
  const res = await fetch(`/api/guestbook?all=${all}`);
  if (!res.ok) {
    throw new Error("Erreur lors du chargement des vœux.");
  }
  const data = await res.json();
  return {
    entries: data.entries ?? [],
    total: data.total ?? 0,
  };
}

// ─── Main Component ────────────────────────────────────────────
export default function GuestbookSection() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [total, setTotal] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(FormSchema),
  });

  useEffect(() => {
    let cancelled = false;
    requestGuestbookEntries(false)
      .then((data) => {
        if (!cancelled) {
          setEntries(data.entries);
          setTotal(data.total);
        }
      })
      .catch(() => {
        // Silently preserve empty state on initial load failure
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const onSubmit = async (data: FormData) => {
    setSubmitError(null);
    setSubmitSuccess(false);
    try {
      const res = await fetch("/api/guestbook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Impossible d'enregistrer votre message.");
      }
      const newEntry: Entry = { ...json.entry, id: json.entry.id };
      setEntries((prev) => [newEntry, ...prev]);
      setTotal((prev) => prev + 1);
      reset();
      setSubmitSuccess(true);
      setTimeout(() => setSubmitSuccess(false), 5000);
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : "Une erreur réseau est survenue. Veuillez réessayer.";
      setSubmitError(message);
    }
  };

  const handleShowAll = async () => {
    setShowAll(true);
    try {
      const data = await requestGuestbookEntries(true);
      setEntries(data.entries);
      setTotal(data.total);
    } catch {
      // Keep existing entries if request fails
    }
  };

  return (
    <SectionWrapper id="livre-dor" gradient="lavender">
      {/* Header */}
      <div className="text-center mb-14">
        <p className="font-sans text-label-sm text-primary uppercase tracking-[0.3em] mb-3">Partagez votre amour</p>
        <h2 className="font-display text-4xl md:text-5xl font-bold text-plum mb-4">
          Livre d&apos;Or &amp; Cadeaux
        </h2>
        <div className="floral-divider"><span className="text-rose text-xl">❀</span></div>
      </div>

      <div className="grid md:grid-cols-2 gap-12 items-start">
        {/* ── GUESTBOOK ── */}
        <div>
          <h3 className="font-display text-2xl font-semibold text-plum mb-2 flex items-center gap-2">
            <span className="text-primary"><IconBook /></span>
            Livre d&apos;Or
          </h3>
          <p className="font-sans text-on-surface-variant text-sm mb-6">
            Laissez un message tendre pour Sandrine &amp; Alain.
          </p>

          {/* Form */}
          <GlassCard className="p-6 mb-6" floral>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <div className="relative">
                <label className="wedding-input-label font-sans text-label-sm text-on-surface-variant uppercase tracking-wider text-xs">
                  Votre nom
                </label>
                <input {...register("authorName")} className="wedding-input" placeholder="Marie Dupont" />
                {errors.authorName && <p className="text-error text-xs mt-1">{errors.authorName.message}</p>}
              </div>

              <div className="relative">
                <label className="wedding-input-label font-sans text-label-sm text-on-surface-variant uppercase tracking-wider text-xs">
                  Votre message
                </label>
                <textarea
                  {...register("message")}
                  rows={4}
                  className="wedding-input resize-none"
                  placeholder="Félicitations aux mariés ! Que votre amour rayonne pour l'éternité..."
                />
                {errors.message && <p className="text-error text-xs mt-1">{errors.message.message}</p>}
              </div>

              {submitError && (
                <div className="p-3 rounded-xl bg-error/10 border border-error/20 text-error font-sans text-xs">
                  ⚠️ {submitError}
                </div>
              )}

              {submitSuccess && (
                <div
                  className="p-3 rounded-xl font-sans text-xs border"
                  style={{
                    backgroundColor: "rgba(146, 168, 126, 0.16)",
                    borderColor: "rgba(146, 168, 126, 0.45)",
                    color: "#534247",
                  }}
                >
                  ✓ Merci ! Votre vœu a bien été déposé dans le Livre d&apos;Or.
                </div>
              )}

              <button type="submit" disabled={isSubmitting} className="btn-primary w-full justify-center py-3 flex items-center gap-2">
                {isSubmitting ? (
                  <>
                    <IconLoader />
                    Envoi en cours...
                  </>
                ) : (
                  <>
                    <IconPen />
                    Déposer mon vœu
                  </>
                )}
              </button>
            </form>
          </GlassCard>

          {/* Entries list */}
          <div className="space-y-4">
            <AnimatePresence initial={false}>
              {entries.map((entry, idx) => (
                <motion.div
                  key={entry.id ?? entry._id ?? idx}
                  initial={{ opacity: 0, y: -20, rotate: -1 }}
                  animate={{ opacity: 1, y: 0, rotate: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.4 }}
                >
                  <GlassCard className="p-5" hover>
                    <div className="flex items-start gap-3">
                      <div
                        className="w-10 h-10 rounded-full flex-shrink-0 flex items-center justify-center font-display font-bold text-white"
                        style={{ background: "linear-gradient(135deg, #DB779B, #86437E)" }}
                      >
                        {entry.authorName.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between mb-1">
                          <p className="font-sans font-semibold text-plum text-sm">{entry.authorName}</p>
                          <p className="font-sans text-xs text-on-surface-variant">
                            {new Date(entry.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
                          </p>
                        </div>
                        <p className="font-display italic text-on-surface-variant text-sm leading-relaxed">
                          &quot;{entry.message}&quot;
                        </p>
                      </div>
                    </div>
                  </GlassCard>
                </motion.div>
              ))}
            </AnimatePresence>

            {!showAll && total > entries.length && (
              <motion.div className="text-center pt-2">
                <button
                  onClick={handleShowAll}
                  className="btn-secondary text-sm flex items-center gap-2 mx-auto"
                >
                  <span>Voir tous les vœux</span>
                  <motion.span
                    animate={{ y: [0, 4, 0] }}
                    transition={{ duration: 1.5, repeat: Infinity }}
                  >
                    <IconChevronDown />
                  </motion.span>
                  <span className="ml-1 text-xs text-on-surface-variant">({total} vœux)</span>
                </button>
              </motion.div>
            )}

            {entries.length === 0 && (
              <div className="text-center text-on-surface-variant font-sans text-sm py-8 flex flex-col items-center gap-3">
                <IconNoteEmpty />
                <p>Soyez le premier à laisser un message !</p>
              </div>
            )}
          </div>
        </div>

        {/* ── CADEAUX ── */}
        <div>
          <h3 className="font-display text-2xl font-semibold text-plum mb-2 flex items-center gap-2">
            <span className="text-primary"><IconGift /></span>
            Cadeaux
          </h3>
          <p className="font-sans text-on-surface-variant text-sm mb-6">
            Une attention libre pour accompagner cette nouvelle étape.
          </p>

          <GlassCard className="p-8 md:p-10 text-center" floral>
            <div
              className="w-16 h-16 rounded-full mx-auto mb-5 flex items-center justify-center text-primary"
              style={{
                background: "radial-gradient(circle, rgba(219,119,155,0.22) 0%, rgba(134,67,126,0.10) 70%)",
                boxShadow: "0 0 28px rgba(219, 119, 155, 0.28)",
                border: "1px solid rgba(219, 119, 155, 0.35)",
              }}
            >
              <IconGiftLarge />
            </div>

            <p className="font-sans text-label-sm text-primary uppercase tracking-[0.25em] mb-4">
              Une attention libre
            </p>

            <blockquote className="font-display italic text-lg md:text-xl text-plum leading-relaxed max-w-md mx-auto">
              « La plus belle femme ne pouvant offrir que ce qu&apos;elle a, vos cadeaux de toute nature seront les bienvenus. »
            </blockquote>

            <div className="floral-divider my-6">
              <span className="text-rose text-lg">❀</span>
            </div>

            <p className="font-display font-semibold text-base text-primary tracking-wide">
              Sandrine &amp; Alain Duclot
            </p>
          </GlassCard>
        </div>
      </div>
    </SectionWrapper>
  );
}
