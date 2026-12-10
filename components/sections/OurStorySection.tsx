"use client";

import { motion } from "framer-motion";

const MILESTONES = [
  {
    period: "An 2000",
    title: "La première rencontre",
    desc: "Un après-midi ordinaire qui allait changer nos vies à jamais. Un regard croisé, un sourire timide, et le monde s'est arrêté de tourner autour de nous.",
  },
  {
    period: "An 2000",
    title: "Le premier rendez-vous",
    desc: "Une rencontre qui a duré le temps d'un après-midi, pendant laquelle nos échanges nous ont permis de nous rendre compte que nous nous lancions dans une autre étape importante de nos vies.",
  },
  {
    period: "An 2001",
    title: "Le voyage qui a tout scellé",
    desc: "Partis de Douala, chef-lieu du département du Wouri, pour Eséka, chef-lieu du département du Nyong-et-Kellé, un week-end a marqué le début de notre véritable engagement.",
  },
  {
    period: "An 2001",
    title: "La demande en mariage",
    desc: "Alain Duclot et Sandrine, après avoir réfléchi ensemble sur le devenir de leur relation amoureuse, ont pris la résolution de se rendre aux domiciles des parents et futurs beaux-parents, pour rendre effective la demande en mariage.",
  },
  {
    period: "05 Décembre 2002",
    title: "Le grand jour — Acte 1",
    desc: "ACTE 1 : Au centre d'État civil de Déido et Akwa Nord, l'Officier dudit centre a prononcé leur union par le mariage civil après qu'ils ont déclaré vouloir l'un et l'autre se prendre pour époux.",
  },
  {
    period: "05 Décembre 2007",
    title: "Un autre grand jour — Acte 2",
    desc: "ACTE 2 : Pour une union traditionnelle selon les rites et coutumes locaux, le mariage coutumier s'est célébré à Badjonzou par Bazou.",
  },
  {
    period: "14 Février 2026",
    title: "La promesse réaffirmée",
    desc: "Au cours d'une célébration de la fête de la Saint-Valentin, Alain Duclot réaffirme à Sandrine avoir gardé sa promesse, à savoir : celle de célébrer leur mariage religieux.",
  },
  {
    period: "Août 2026",
    title: "L'annonce de la promesse",
    desc: "Déclaration et annonce de la promesse devant le Curé de la Paroisse Sacré-Cœur de Ndiangdam à Bafoussam.",
  },
  {
    period: "23 Janvier 2027",
    title: "Le grand jour",
    desc: "Nous sommes devenus les gardiens d'une promesse. Entourés de ceux que nous aimons, nous scellerons notre amour pour l'éternité.",
  },
];

export default function OurStorySection() {
  return (
    <section id="notre-histoire" className="py-20 sm:py-28 px-4 flex flex-col items-center w-full" style={{ backgroundColor: "#faeaed" }}>
      <style dangerouslySetInnerHTML={{ __html: `
        /* Conteneur principal de la timeline */
        .timeline-custom {
            position: relative;
            padding-left: 2rem;
        }

        /* Ligne verticale */
        .timeline-custom::before {
            content: '';
            position: absolute;
            left: 7px;
            top: 8px;
            bottom: 8px;
            width: 2px;
            background: linear-gradient(
                180deg,
                #DB779B, /* wp = rose */
                #86437E, /* wp = plum */
                #92A87E  /* wo = sage */
            );
            border-radius: 2px;
        }

        /* Chaque élément de l'histoire */
        .timeline-item-custom {
            position: relative;
            margin-bottom: 2rem;
        }
        .timeline-item-custom:last-child {
            margin-bottom: 0;
        }

        /* Les points sur la ligne */
        .timeline-dot-custom {
            position: absolute;
            left: -2rem;
            top: 6px;
            width: 16px;
            height: 16px;
            border-radius: 50%;
            border: 3px solid #86437E; /* primary plum */
            background: white;
            z-index: 1;
            transition: background 0.3s, transform 0.3s;
        }

        /* Animation au survol */
        .timeline-item-custom:hover .timeline-dot-custom {
            background: #86437E;
            transform: scale(1.3);
        }

        /* Réduction de la ligne de séparation florale */
        .floral-divider-custom {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 1.5rem;
            margin: 1.5rem 0;
        }
        .floral-divider-custom .line {
            height: 1px;
            width: 80px; 
            background: linear-gradient(90deg, transparent, rgba(217, 161, 212, 0.6), transparent);
        }
      `}} />

      <div className="w-full" style={{ maxWidth: "768px" }}>

        {/* TITRE */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <p className="font-sans text-xs tracking-[0.3em] uppercase mb-3 text-[#92A87E]">
            Comment tout a commencé
          </p>

          <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold mb-6 text-[#86437E]">
            Notre Histoire
          </h2>

          <div className="floral-divider-custom">
            <span className="line"></span>
            <span className="text-[#DB779B] text-xl">♥</span>
            <span className="line"></span>
          </div>
        </motion.div>

        {/* TIMELINE */}
        <div className="timeline-custom">
          {MILESTONES.map((milestone, index) => (
            <motion.div 
              key={index}
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: Math.min(index * 0.05, 0.25) }}
              className="timeline-item-custom"
            >
              <div className="timeline-dot-custom"></div>

              <p className="font-sans text-xs tracking-[0.2em] uppercase mb-1 text-[#92A87E]">
                {milestone.period}
              </p>

              <h3 className="font-display text-xl font-semibold mb-2 text-[#86437E]">
                {milestone.title}
              </h3>

              <p className="font-sans text-sm leading-relaxed" style={{ color: "#7A5D75" }}>
                {milestone.desc}
              </p>
            </motion.div>
          ))}
        </div>

      </div>
    </section>
  );
}
