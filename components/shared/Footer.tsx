"use client";

import { motion } from "framer-motion";

export default function Footer() {
  return (
    <footer className="relative bg-background overflow-hidden border-t border-outline-variant/30 flex flex-col items-center w-full">
      <div className="absolute inset-0 pointer-events-none" aria-hidden>
        <div
          className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] rounded-t-full opacity-20 blur-3xl float-anim"
          style={{ background: "radial-gradient(ellipse at bottom, #9b5185, transparent)" }}
        />
      </div>

      <div 
        className="w-full relative z-10 px-5 pt-20 pb-12 flex flex-col items-center text-center mx-auto"
        style={{ maxWidth: "1120px" }}
      >
        {/* Logo / Initials */}
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="w-28 h-28 rounded-full glass flex items-center justify-center mb-6 shadow-glass px-2"
          style={{ background: "linear-gradient(135deg, rgba(239,223,225,0.5), rgba(250,234,237,0.8))" }}
        >
          <span className="font-display font-bold text-[32px] tracking-tight leading-none text-gradient-rose">S&amp;AD</span>
        </motion.div>

        <h2 className="font-display text-2xl md:text-3xl text-plum mb-3">
          Nous vous attendons avec impatience.
        </h2>
        
        <p className="font-sans text-on-surface-variant mb-10 max-w-md">
          Merci de partager avec nous la joie de ce nouvel engagement.
        </p>

        <div className="floral-divider w-full max-w-xs mb-10">
          <span className="text-rose text-sm">❀ ❀ ❀</span>
        </div>

        <div className="flex flex-col md:flex-row items-center gap-4 md:gap-8 font-sans text-xs text-on-surface-variant uppercase tracking-widest text-center">
          <p>© 2027 Sandrine & Alain Duclot</p>
          <span className="hidden md:block w-1 h-1 rounded-full bg-outline-variant" />
          <p>Les Gardiens d&apos;une Promesse</p>
          <span className="hidden md:block w-1 h-1 rounded-full bg-outline-variant" />
          <p>Bafoussam, Cameroun</p>
        </div>

        <a
          href="https://www.linkedin.com/in/at-dev10/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Profil LinkedIn de at-dev"
          className="group mt-6 inline-flex items-center gap-1.5 rounded-full border border-outline-variant/40 bg-white/40 px-4 py-1.5 font-sans text-xs text-on-surface-variant/85 backdrop-blur-sm transition-all duration-300 hover:bg-rose/10 hover:border-rose/40 hover:-translate-y-0.5 hover:shadow-glass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose/50"
        >
          <span>Fait avec</span>
          <span
            aria-hidden="true"
            className="inline-block text-rose transition-transform duration-300 group-hover:scale-125"
          >
            ♥
          </span>
          <span>par</span>
          <span className="font-semibold text-plum transition-colors duration-300 group-hover:text-primary">
            at-dev
          </span>
          <span
            aria-hidden="true"
            className="inline-block text-[11px] text-on-surface-variant/70 transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
          >
            ↗
          </span>
        </a>
      </div>
    </footer>
  );
}
