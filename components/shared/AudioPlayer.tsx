"use client";

import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { createPortal } from "react-dom";

const emptySubscribe = () => () => {};

export default function AudioPlayer() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const hasStartedRef = useRef(false);
  const userPausedRef = useRef(false);
  const cleanupFallbackRef = useRef<(() => void) | null>(null);
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);

  useEffect(() => {
    const clearFallbackListeners = () => {
      if (cleanupFallbackRef.current) {
        cleanupFallbackRef.current();
        cleanupFallbackRef.current = null;
      }
    };

    const startPlayback = (enableInteractionFallback: boolean) => {
      const audio = audioRef.current;
      if (!audio || userPausedRef.current) return;

      audio.volume = 0.5;
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            clearFallbackListeners();
            if (!userPausedRef.current) {
              setIsPlaying(true);
            }
          })
          .catch((err) => {
            console.warn(
              "La lecture automatique audio a été bloquée par le navigateur.",
              err
            );
            setIsPlaying(false);

            if (!enableInteractionFallback || userPausedRef.current) return;

            clearFallbackListeners();

            const handleFirstInteraction = (event: Event) => {
              if (
                event.target instanceof Element &&
                event.target.closest("[data-audio-toggle]")
              ) {
                return;
              }
              clearFallbackListeners();
              if (userPausedRef.current || !audioRef.current) return;

              audioRef.current.volume = 0.5;
              const retryPromise = audioRef.current.play();
              if (retryPromise !== undefined) {
                retryPromise
                  .then(() => {
                    if (!userPausedRef.current) {
                      setIsPlaying(true);
                    }
                  })
                  .catch(() => {
                    setIsPlaying(false);
                  });
              } else {
                setIsPlaying(true);
              }
            };

            window.addEventListener("pointerdown", handleFirstInteraction, {
              once: true,
            });
            window.addEventListener("keydown", handleFirstInteraction, {
              once: true,
            });

            cleanupFallbackRef.current = () => {
              window.removeEventListener("pointerdown", handleFirstInteraction);
              window.removeEventListener("keydown", handleFirstInteraction);
            };
          });
      } else {
        clearFallbackListeners();
        setIsPlaying(true);
      }
    };

    const handleEnvelopeOpened = () => {
      if (hasStartedRef.current) return;
      hasStartedRef.current = true;
      setHasStarted(true);
      startPlayback(false);
    };

    const handleEnvelopeAlreadyOpened = () => {
      if (hasStartedRef.current) return;
      hasStartedRef.current = true;
      setHasStarted(true);
      startPlayback(true);
    };

    window.addEventListener("envelope-opened", handleEnvelopeOpened);
    window.addEventListener(
      "envelope-already-opened",
      handleEnvelopeAlreadyOpened
    );

    return () => {
      window.removeEventListener("envelope-opened", handleEnvelopeOpened);
      window.removeEventListener(
        "envelope-already-opened",
        handleEnvelopeAlreadyOpened
      );
      clearFallbackListeners();
    };
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (cleanupFallbackRef.current) {
      cleanupFallbackRef.current();
      cleanupFallbackRef.current = null;
    }

    if (isPlaying) {
      userPausedRef.current = true;
      audio.pause();
      setIsPlaying(false);
    } else {
      userPausedRef.current = false;
      audio.volume = 0.5;
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            setIsPlaying(true);
          })
          .catch((err) => {
            console.warn("Impossible de lancer la musique.", err);
            setIsPlaying(false);
          });
      } else {
        setIsPlaying(true);
      }
    }
  };

  return (
    <>
      <audio
        ref={audioRef}
        loop
        // Fichier hébergé localement pour contourner les protections CORS et de lecture
        src="/music/Ed_Sheeran_-_Photograph_ScaryBeatz.com.mp3"
      />

      {isClient &&
        createPortal(
          <AnimatePresence>
            {hasStarted && (
              <motion.button
                data-audio-toggle
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                onClick={togglePlay}
                className="fixed bottom-[96px] right-6 z-[990] w-12 h-12 md:w-14 md:h-14 rounded-full bg-plum border border-rose/30 flex items-center justify-center shadow-glass cursor-pointer overflow-hidden group hover:scale-105 transition-transform"
                aria-label={isPlaying ? "Mettre en pause la musique" : "Reprendre la musique"}
                style={{ boxShadow: "0 8px 32px rgba(134, 67, 126, 0.4)" }}
              >
                <div className="flex items-end justify-center gap-[3px] w-5 h-5 md:w-6 md:h-6">
                  {[1, 2, 3, 4].map((bar) => (
                    <motion.div
                      key={bar}
                      className="w-[3px] md:w-1 bg-[#FFF8F8] rounded-t-sm"
                      initial={{ height: "20%" }}
                      animate={
                        isPlaying
                          ? {
                              height: ["20%", "90%", "40%", "100%", "30%"],
                            }
                          : { height: "20%" }
                      }
                      transition={
                        isPlaying
                          ? {
                              duration: 0.8 + bar * 0.2,
                              repeat: Infinity,
                              repeatType: "reverse",
                              ease: "easeInOut",
                              delay: bar * 0.1,
                            }
                          : { duration: 0.3 }
                      }
                    />
                  ))}
                </div>

                {/* Hover overlay hint */}
                <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
              </motion.button>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
