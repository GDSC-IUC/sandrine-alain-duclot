"use client";

import { motion } from "framer-motion";
import React from "react";

const PALETTE_COLORS = [
  {
    name: "Rose poudré",
    hex: "#F1C9CD",
    meaning: "Amour, tendresse et douceur",
    className: "palette-blush",
  },
  {
    name: "Rose soutenu",
    hex: "#DB779B",
    meaning: "Joie, affection et sérénité",
    className: "palette-rose",
  },
  {
    name: "Lilas / Lavande",
    hex: "#D9A1D4",
    meaning: "Foi et sérénité",
    className: "palette-lavender",
  },
  {
    name: "Violet profond",
    hex: "#86437E",
    meaning: "Richesse spirituelle et clairvoyance",
    className: "palette-plum",
  },
  {
    name: "Vert sauge",
    hex: "#92A87E",
    meaning: "Renaissance, vitalité, restauration et renouveau",
    className: "palette-sage",
  },
];

export default function DressCodeSection() {
  return (
    <section id="dress-code" className="relative w-full overflow-hidden flex flex-col items-center">
      <style dangerouslySetInnerHTML={{ __html: `
        :root {
            --rose: #DB779B;
            --lavender: #D9A1D4;
            --plum: #86437E;
            --sage: #92A87E;
            --cream: #FFF9F5;
        }

        #dress-code {
            padding: 96px 16px;
            background: linear-gradient(
                180deg,
                var(--cream) 0%,
                #f5e0e3 50%,
                var(--cream) 100%
            );
        }

        .dresscode-container {
            max-width: 1024px;
            margin: auto;
            position: relative;
            z-index: 10;
            text-align: center;
            width: 100%;
        }

        .palette-list {
            display: flex;
            flex-wrap: wrap;
            align-items: flex-start;
            justify-content: center;
            gap: 36px 24px;
        }

        .palette-item {
            display: flex;
            flex-direction: column;
            align-items: center;
            text-align: center;
            gap: 10px;
            width: 168px;
        }

        .swatch {
            width: 68px;
            height: 68px;
            border-radius: 50%;
            position: relative;
            box-shadow: 0 4px 20px rgba(0,0,0,0.12);
            transition: transform 0.3s ease;
            cursor: pointer;
            margin-bottom: 4px;
        }

        .swatch:hover {
            transform: scale(1.15);
        }

        .swatch::after {
            content: '';
            position: absolute;
            inset: -5px;
            border-radius: 50%;
            border: 1.5px dashed rgba(134,67,126,0.2);
        }

        .palette-blush {
            background: linear-gradient(135deg, #F1C9CD, #f7dfe1);
            border: 1px solid rgba(134, 67, 126, 0.14);
            box-shadow: 0 4px 20px rgba(241, 201, 205, 0.45);
        }

        .palette-rose {
            background: linear-gradient(135deg, #DB779B, #e895b0);
            box-shadow: 0 4px 20px rgba(219,119,155,0.3);
        }

        .palette-lavender {
            background: linear-gradient(135deg, #D9A1D4, #e6bee2);
            box-shadow: 0 4px 20px rgba(217,161,212,0.3);
        }

        .palette-plum {
            background: linear-gradient(135deg, #86437E, #a85d9e);
            box-shadow: 0 4px 20px rgba(134,67,126,0.3);
        }

        .palette-sage {
            background: linear-gradient(135deg, #92A87E, #b2c5a1);
            box-shadow: 0 4px 20px rgba(146, 168, 126, 0.35);
        }

        .palette-name {
            color: rgba(134, 67, 126, 0.85);
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 1px;
            font-weight: 600;
            font-family: 'DM Sans', sans-serif;
        }

        .palette-code {
            color: rgba(134, 67, 126, 0.55);
            font-size: 11px;
            font-family: monospace;
        }

        .palette-meaning {
            color: #534247;
            font-size: 13px;
            line-height: 1.45;
            font-family: 'DM Sans', sans-serif;
            font-style: italic;
        }

        @keyframes floatSway {
            0%, 100% { transform: translateY(0) rotate(var(--rot-start)); }
            50% { transform: translateY(-18px) rotate(var(--rot-end)); }
        }

        .float-flower {
            position: absolute;
            pointer-events: none;
            animation: floatSway var(--dur) ease-in-out infinite;
            animation-delay: var(--delay);
            opacity: var(--op, 0.25);
        }

        @media (max-width: 640px) {
            #dress-code {
                padding: 70px 16px;
            }
            .dresscode-header {
                margin-bottom: 40px;
            }
            .dresscode-header h2 {
                font-size: 28px;
            }
            .palette-list {
                gap: 28px 16px;
            }
            .palette-item {
                width: 144px;
            }
            .swatch {
                width: 60px;
                height: 60px;
            }
        }

        @media (prefers-reduced-motion: reduce) {
            .float-flower {
                animation: none !important;
            }
            .swatch {
                transition: none;
            }
        }
      `}} />

      {/* Decorative Flower 1 */}
      <svg
        className="float-flower"
        style={{
          top: "10%",
          left: "3%",
          width: "100px",
          height: "100px",
          "--dur": "10s",
          "--delay": "1s",
          "--rot-start": "-5deg",
          "--rot-end": "5deg",
          "--op": "0.16",
        } as React.CSSProperties}
        viewBox="0 0 200 200"
        fill="none"
      >
        <path d="M0 200 C30 160 60 120 95 85" stroke="#92A87E" strokeWidth="1" opacity="0.4" />
        <ellipse cx="95" cy="85" rx="8" ry="13" fill="#DB779B" opacity="0.35" transform="rotate(-15,95,85)" />
        <ellipse cx="105" cy="80" rx="7" ry="12" fill="#D9A1D4" opacity="0.3" transform="rotate(35,105,80)" />
        <circle cx="95" cy="85" r="5" fill="#D9A1D4" opacity="0.4" />
      </svg>

      {/* Decorative Flower 2 */}
      <svg
        className="float-flower"
        style={{
          bottom: "10%",
          right: "3%",
          width: "100px",
          height: "100px",
          "--dur": "11s",
          "--delay": "3s",
          "--rot-start": "5deg",
          "--rot-end": "-5deg",
          "--op": "0.16",
          transform: "scaleX(-1)",
        } as React.CSSProperties}
        viewBox="0 0 200 200"
        fill="none"
      >
        <path d="M0 200 C30 160 60 120 95 85" stroke="#92A87E" strokeWidth="1" opacity="0.4" />
        <ellipse cx="95" cy="85" rx="8" ry="13" fill="#D9A1D4" opacity="0.35" transform="rotate(10,95,85)" />
        <ellipse cx="85" cy="90" rx="7" ry="12" fill="#DB779B" opacity="0.3" transform="rotate(-50,85,90)" />
        <circle cx="95" cy="85" r="5" fill="#DB779B" opacity="0.4" />
      </svg>

      {/* Content Container */}
      <div className="dresscode-container">
        
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, ease: "easeOut" }}
          className="text-center mb-14"
        >
          <p className="font-sans text-label-sm text-primary uppercase tracking-[0.3em] mb-3">Tenue de Cérémonie</p>
          <h2 className="font-display text-4xl md:text-5xl font-bold text-plum mb-4">
            Code Vestimentaire
          </h2>
          <div className="floral-divider">
            <span className="text-rose text-xl">❀</span>
          </div>
        </motion.div>

        {/* Content & Palettes */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, delay: 0.15, ease: "easeOut" }}
        >
          <p className="font-sans text-body-lg text-on-surface-variant max-w-2xl mx-auto text-center mb-14">
            Pour honorer la beauté de ce moment, nous vous invitons à adopter notre palette florale.
            Tenues de cérémonie requises — laissez-nous vous guider dans vos choix.
          </p>

          <div className="palette-list">
            {PALETTE_COLORS.map((color) => (
              <div key={color.hex} className="palette-item">
                <div className={`swatch ${color.className}`}></div>
                <span className="palette-name">{color.name}</span>
                <code className="palette-code">{color.hex}</code>
                <span className="palette-meaning">{color.meaning}</span>
              </div>
            ))}
          </div>
        </motion.div>

      </div>
    </section>
  );
}
