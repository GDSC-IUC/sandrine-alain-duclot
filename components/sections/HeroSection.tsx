"use client";

import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";

const ENVELOPE_STORAGE_KEY = "wedding_sandrine_alain_envelope_opened";

type EnvelopeStage = "checking" | "closed" | "opening" | "hidden";

export default function HeroSection() {
  const [envelopeStage, setEnvelopeStage] = useState<EnvelopeStage>("checking");
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showEnvelopeOverlay =
    envelopeStage === "closed" || envelopeStage === "opening";
  const isEnvelopeOpening = envelopeStage === "opening";
  const isHeroVisible = envelopeStage === "hidden";

  // Déterminer au montage si l'enveloppe a déjà été ouverte sur ce navigateur
  useEffect(() => {
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (cancelled) return;

      let alreadyOpened = false;
      try {
        alreadyOpened =
          window.localStorage.getItem(ENVELOPE_STORAGE_KEY) === "true";
      } catch {
        alreadyOpened = false;
      }

      if (alreadyOpened) {
        setEnvelopeStage("hidden");
        window.dispatchEvent(new Event("envelope-already-opened"));
      } else {
        setEnvelopeStage("closed");
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Nettoyer le timer d'animation en cas de démontage
  useEffect(() => {
    return () => {
      if (openTimerRef.current !== null) {
        clearTimeout(openTimerRef.current);
      }
    };
  }, []);

  // Bloquer le scroll uniquement tant que l'enveloppe est visible
  useEffect(() => {
    if (showEnvelopeOverlay) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [showEnvelopeOverlay]);

  const handleOpenEnvelope = () => {
    if (envelopeStage !== "closed") return;
    setEnvelopeStage("opening");

    try {
      window.localStorage.setItem(ENVELOPE_STORAGE_KEY, "true");
    } catch {
      // Ignore storage quota or privacy-mode errors
    }

    // L'enveloppe disparaît et le scroll est réactivé après 2.4s
    openTimerRef.current = setTimeout(() => {
      openTimerRef.current = null;
      setEnvelopeStage("hidden");
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("envelope-opened"));
      }
    }, 2400);
  };

  return (
    <>
      {/* ── ENVELOPPE GLOBALE OVERLAY ── */}
      {showEnvelopeOverlay && (
        <div
          className="envelope-overlay"
          id="envelopeOverlay"
          role="dialog"
          aria-label="Invitation"
        >
          <div
            className={`envelope-wrapper ${isEnvelopeOpening ? "opened" : ""}`}
            id="envelopeWrapper"
          >
            <div className="envelope-body"></div>
            <div className="envelope-flap"></div>
            <div className="envelope-seal"></div>
            <div className="envelope-card-inner">
              <p
                style={{
                  fontFamily: "Playfair Display, Georgia, serif",
                  color: "#86437E",
                  fontSize: "17px",
                  fontStyle: "italic",
                  lineHeight: 1.5,
                }}
              >
                Sandrine & Alain Duclot
                <br />
                <span style={{ fontSize: "13px", fontStyle: "normal", opacity: 0.6, fontFamily: "DM Sans, sans-serif" }}>
                  vous invitent à leur mariage
                </span>
                <br />
                <span style={{ fontSize: "14px", fontStyle: "normal", opacity: 0.8, fontFamily: "DM Sans, sans-serif", fontWeight: 500, marginTop: "8px", display: "inline-block" }}>
                  23 Janvier 2027
                </span>
              </p>
            </div>
          </div>

          <button
            className="open-btn"
            id="openBtn"
            aria-label="Ouvrir l'invitation"
            onClick={handleOpenEnvelope}
            style={{
              opacity: isEnvelopeOpening ? 0 : 1,
              pointerEvents: isEnvelopeOpening ? "none" : "auto",
            }}
          >
            Ouvrir l&apos;invitation
          </button>
        </div>
      )}

      {/* ── CONTENU PRINCIPAL (HERO) ── */}
      <section
        id="accueil"
        className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden py-24"
        style={{
          opacity: showEnvelopeOverlay ? 0 : 1,
          transition: "opacity 1.2s ease",
          background: "linear-gradient(180deg, #683c61 0%, #9b5185 45%, #ca7395 100%)",
        }}
      >
        {/* Cercles fins graphiques en background */}
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-40" aria-hidden>
          <div className="absolute w-[700px] h-[700px] rounded-full border-[0.5px] border-white/20 -translate-x-[40%]" />
          <div className="absolute w-[700px] h-[700px] rounded-full border-[0.5px] border-white/20 translate-x-[40%]" />
        </div>

        {/* Top floral decoration left (Comme demandé) */}
        <div className="absolute top-0 left-0 pointer-events-none opacity-40">
          <svg className="w-64 h-64" viewBox="0 0 200 200">
            <path d="M-20 -20 Q50 150 150 50" stroke="#FFF8F8" strokeWidth="0.5" fill="none" />
            <ellipse cx="60" cy="50" rx="4" ry="8" fill="#FFF8F8" opacity="0.5" transform="rotate(30 60 50)" />
          </svg>
        </div>

        <div className="relative z-10 flex flex-col items-center text-center text-white px-5">
          {/* Surtitre */}
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={isHeroVisible ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 1, delay: 0.2 }}
            className="font-sans text-xs uppercase tracking-[0.3em] text-white/80 font-medium"
          >
            NOUS NOUS MARIONS
          </motion.p>

          {/* Titre principal */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isHeroVisible ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 1, delay: 0.4 }}
            style={{ marginTop: "40px" }}
            className="flex flex-col items-center leading-none"
          >
            <h1 className="font-display text-5xl md:text-7xl font-bold mb-2">
              Les gardiens
            </h1>
            <h2 className="font-display text-5xl md:text-7xl italic font-normal">
              d&apos;une promesse
            </h2>
            <p className="font-display italic text-base sm:text-lg md:text-xl text-white/90 max-w-xl mt-5 leading-relaxed">
              « Entre tempêtes et victoires, nous avons gardé sa promesse 25 ans après »
            </p>
          </motion.div>

          {/* Séparateur */}
          <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            animate={isHeroVisible ? { opacity: 1, scale: 1 } : {}}
            transition={{ duration: 1, delay: 0.6 }}
            style={{ marginTop: "56px", marginBottom: "56px" }}
            className="flex items-center gap-6"
          >
            <div className="h-[1px] w-20 bg-white/20" />
            <div className="w-2.5 h-2.5 rotate-45 border-[0.5px] border-white/60 flex items-center justify-center">
              <div className="w-1 h-1 bg-white/60 rounded-full" />
            </div>
            <div className="h-[1px] w-20 bg-white/20" />
          </motion.div>

          {/* Noms et date */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={isHeroVisible ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 1, delay: 0.8 }}
          >
            <h3 className="font-display text-4xl md:text-5xl text-white" style={{ marginBottom: "20px" }}>
              Sandrine & Alain Duclot
            </h3>
            <p className="font-sans text-[13px] md:text-sm uppercase tracking-[0.3em] text-white/90 font-medium">
              23 JANVIER 2027
            </p>
          </motion.div>

          {/* Compte à rebours */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isHeroVisible ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 1, delay: 1 }}
            style={{ marginTop: "60px" }}
          >
            <HeroCountdown />
          </motion.div>

        </div>

        {/* Indicateur de scroll — épinglé en bas de la section */}
        <motion.a
          href="#notre-histoire"
          initial={{ opacity: 0 }}
          animate={isHeroVisible ? { opacity: 1 } : {}}
          transition={{ duration: 1, delay: 2 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 text-white/60 hover:text-white transition-colors z-10"
        >
          <motion.svg
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            xmlns="http://www.w3.org/2000/svg"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9"></polyline>
          </motion.svg>
        </motion.a>
      </section>
    </>
  );
}

// Composant Countdown spécifique au Hero
const TARGET_DATE_MS = new Date("2027-01-23T12:30:00+01:00").getTime();

type CountdownValues = {
  jours: number;
  heures: number;
  minutes: number;
  secondes: number;
};

const COUNTDOWN_LABELS: (keyof CountdownValues)[] = [
  "jours",
  "heures",
  "minutes",
  "secondes",
];

function computeTimeLeft(): CountdownValues {
  const diff = TARGET_DATE_MS - Date.now();
  if (diff <= 0) {
    return { jours: 0, heures: 0, minutes: 0, secondes: 0 };
  }
  return {
    jours: Math.floor(diff / (1000 * 60 * 60 * 24)),
    heures: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / 1000 / 60) % 60),
    secondes: Math.floor((diff / 1000) % 60),
  };
}

function HeroCountdown() {
  const [timeLeft, setTimeLeft] = useState<CountdownValues | null>(null);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;

    const tick = () => {
      const next = computeTimeLeft();
      setTimeLeft(next);
      if (
        interval !== undefined &&
        next.jours === 0 &&
        next.heures === 0 &&
        next.minutes === 0 &&
        next.secondes === 0
      ) {
        clearInterval(interval);
        interval = undefined;
      }
    };

    const immediateTimer = setTimeout(tick, 0);
    interval = setInterval(tick, 1000);

    return () => {
      clearTimeout(immediateTimer);
      if (interval !== undefined) {
        clearInterval(interval);
      }
    };
  }, []);

  return (
    <div className="flex items-center justify-center gap-3 sm:gap-6 md:gap-8">
      {COUNTDOWN_LABELS.map((label) => (
        <div
          key={label}
          className="flex flex-col items-center justify-center w-[74px] h-24 sm:w-20 sm:h-28 md:w-[105px] md:h-[115px] rounded-2xl md:rounded-[20px]"
          style={{
            background: "rgba(255, 255, 255, 0.12)",
            backdropFilter: "blur(6px)",
            border: "1px solid rgba(255, 255, 255, 0.2)",
            boxShadow: "0 4px 15px rgba(0,0,0,0.05)",
          }}
        >
          <span className="font-display font-bold text-4xl md:text-[44px] text-white tracking-wide">
            {timeLeft !== null ? timeLeft[label].toString() : "--"}
          </span>
          <span className="font-sans text-[9px] md:text-[10px] uppercase tracking-[0.2em] text-white/90 mt-1 md:mt-2 font-medium">
            {label}
          </span>
        </div>
      ))}
    </div>
  );
}
