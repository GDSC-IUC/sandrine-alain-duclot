"use client";

import { useState, useRef, useEffect, useCallback, type FormEvent, type ChangeEvent, type DragEvent } from "react";
import jsQR from "jsqr";

// ─── Shared Admin Types ───────────────────────────────────────
export interface AdminGuest {
  id?: string;
  _id?: string;
  guestCode: string;
  guestType: "single" | "couple";
  firstName: string;
  lastName: string;
  email?: string | null;
  phone: string;
  attending: boolean;
  guestCount: number;
  dietaryReq?: string;
  message?: string | null;
  tableNumber: string | null;
  qrCode?: string;
  checkedIn: boolean;
  checkedInAt: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminStats {
  totalResponses: number;
  confirmedCount: number;
  totalExpectedGuests: number;
  declinedCount: number;
  assignedTablesCount: number;
  checkedInCount: number;
  checkedInPeople: number;
}

export interface AdminGuestbookEntry {
  id?: string;
  _id?: string;
  authorName: string;
  message: string;
  createdAt: string;
}

type VerifyStatus =
  | "valid"
  | "checked_in"
  | "already_checked_in"
  | "not_attending"
  | "not_found"
  | "ambiguous";

interface VerifyApiResponse {
  status?: VerifyStatus;
  message?: string;
  error?: string;
  guest?: AdminGuest | null;
}

interface VerifyDisplayState {
  status: VerifyStatus;
  message?: string;
  guest: AdminGuest | null;
  source: string;
}

interface QrScannerPanelProps {
  onGuestUpdated: (guest: AdminGuest) => void;
}

// ─── Icons ────────────────────────────────────────────────────
function IconCamera() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

function IconUpload() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function IconSearch() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function IconCheckCircle() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function IconAlertTriangle() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function IconXCircle() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="15" y1="9" x2="9" y2="15" />
      <line x1="9" y1="9" x2="15" y2="15" />
    </svg>
  );
}

function IconSpinner({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="animate-spin">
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
}

function IconQr() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3z" />
      <path d="M17 17h4v4h-4z" />
      <path d="M14 20h1" />
      <path d="M20 14h1" />
    </svg>
  );
}

// ─── Helpers ──────────────────────────────────────────────────
function formatFrenchDateTime(iso: string | null | undefined): string {
  if (!iso) return "heure inconnue";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "heure inconnue";
  return date.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getCameraErrorMessage(err: unknown): string {
  if (err instanceof DOMException || (typeof err === "object" && err !== null && "name" in err)) {
    const name = (err as { name?: string }).name;
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      return "Accès à la caméra refusé. Autorisez la caméra dans votre navigateur ou utilisez l'import PNG / code manuel.";
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      return "Aucune caméra détectée sur cet appareil.";
    }
    if (name === "NotReadableError" || name === "TrackStartError") {
      return "La caméra est actuellement utilisée par une autre application.";
    }
    if (name === "SecurityError") {
      return "L'accès caméra requiert une connexion sécurisée (HTTPS).";
    }
  }
  return "Impossible de démarrer la caméra. Essayez l'import d'image PNG ou la saisie manuelle.";
}

function scanCanvasRegion(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetW: number,
  targetH: number,
  boostContrast: boolean
): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(targetW));
  canvas.height = Math.max(1, Math.round(targetH));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const direct = jsQR(imageData.data, canvas.width, canvas.height, {
    inversionAttempts: "attemptBoth",
  });
  if (direct?.data) return direct.data;

  if (!boostContrast) return null;

  // Boost contrast (helps colored plum QR codes on blush backgrounds)
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    const stretched = lum < 170 ? 0 : 255;
    data[i] = stretched;
    data[i + 1] = stretched;
    data[i + 2] = stretched;
    data[i + 3] = 255;
  }
  const boosted = jsQR(data, canvas.width, canvas.height, {
    inversionAttempts: "attemptBoth",
  });
  return boosted?.data ?? null;
}

function decodeQrFromImageElement(img: HTMLImageElement): string | null {
  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;
  if (!nw || !nh) return null;

  const maxDim = Math.max(nw, nh);

  // 1. Gentle scale down if huge (or native if <= 1600px)
  const firstScale = maxDim > 1600 ? 1400 / maxDim : 1;
  const firstResult = scanCanvasRegion(
    img,
    0,
    0,
    nw,
    nh,
    nw * firstScale,
    nh * firstScale,
    false
  );
  if (firstResult) return firstResult;

  // 2. Full resolution (capped at 3200px to stay safe in memory)
  if (firstScale < 1) {
    const fullScale = maxDim > 3200 ? 3200 / maxDim : 1;
    const fullResult = scanCanvasRegion(
      img,
      0,
      0,
      nw,
      nh,
      nw * fullScale,
      nh * fullScale,
      false
    );
    if (fullResult) return fullResult;
  }

  // 3. Moderate scale (960px) with contrast boost (great for PNG passes)
  const midScale = maxDim > 960 ? 960 / maxDim : 1;
  const contrastFull = scanCanvasRegion(
    img,
    0,
    0,
    nw,
    nh,
    nw * midScale,
    nh * midScale,
    true
  );
  if (contrastFull) return contrastFull;

  // 4. Right-half crop (PrintablePass places QR on the right side)
  const halfX = Math.floor(nw * 0.45);
  const halfW = nw - halfX;
  const halfScale = Math.max(halfW, nh) > 1200 ? 1200 / Math.max(halfW, nh) : 1;
  const rightHalfResult = scanCanvasRegion(
    img,
    halfX,
    0,
    halfW,
    nh,
    halfW * halfScale,
    nh * halfScale,
    true
  );
  if (rightHalfResult) return rightHalfResult;

  return null;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Impossible de lire ce fichier image."));
    };
    img.src = objectUrl;
  });
}

// ─── Component ────────────────────────────────────────────────
export default function QrScannerPanel({ onGuestUpdated }: QrScannerPanelProps) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [imageDecoding, setImageDecoding] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [manualInput, setManualInput] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [result, setResult] = useState<VerifyDisplayState | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resultCardRef = useRef<HTMLDivElement | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const lastScanTimeRef = useRef<number>(0);
  const isScanningRef = useRef<boolean>(false);
  const cameraSessionRef = useRef<number>(0);

  const stopCamera = useCallback(() => {
    cameraSessionRef.current += 1;
    isScanningRef.current = false;

    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const scrollResultOnMobile = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024 && resultCardRef.current) {
      resultCardRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, []);

  const verifyCode = useCallback(
    async (rawCode: string, checkIn: boolean, sourceLabel: string) => {
      const trimmed = rawCode.trim();
      if (!trimmed) {
        setVerifyError("Veuillez saisir ou scanner un code valide.");
        return;
      }

      if (checkIn) {
        setCheckingIn(true);
      } else {
        setVerifying(true);
      }
      setVerifyError(null);

      try {
        const res = await fetch("/api/admin/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: trimmed, checkIn }),
        });

        let payload: VerifyApiResponse = {};
        try {
          payload = (await res.json()) as VerifyApiResponse;
        } catch {
          payload = {};
        }

        if (res.status === 401) {
          setVerifyError("Session administrateur expirée. Veuillez recharger la page et vous reconnecter.");
          return;
        }

        if (payload.status) {
          const nextResult: VerifyDisplayState = {
            status: payload.status,
            message: payload.message ?? payload.error,
            guest: payload.guest ?? null,
            source: sourceLabel,
          };
          setResult(nextResult);
          if (checkIn && payload.guest && payload.status === "checked_in") {
            onGuestUpdated(payload.guest);
          }
          scrollResultOnMobile();
          return;
        }

        if (res.status === 404) {
          setResult({
            status: "not_found",
            message: payload.message ?? payload.error ?? "Aucun invité trouvé pour ce passe.",
            guest: null,
            source: sourceLabel,
          });
          scrollResultOnMobile();
          return;
        }

        if (!res.ok) {
          setVerifyError(payload.error ?? payload.message ?? "Erreur lors de la vérification du passe.");
          return;
        }

        if (payload.guest) {
          const derivedStatus: VerifyStatus = !payload.guest.attending
            ? "not_attending"
            : payload.guest.checkedIn
              ? checkIn
                ? "checked_in"
                : "already_checked_in"
              : "valid";
          setResult({
            status: derivedStatus,
            message: payload.message,
            guest: payload.guest,
            source: sourceLabel,
          });
          if (checkIn && payload.guest.checkedIn) {
            onGuestUpdated(payload.guest);
          }
          scrollResultOnMobile();
        }
      } catch {
        setVerifyError("Erreur réseau lors de la vérification. Vérifiez votre connexion.");
      } finally {
        setVerifying(false);
        setCheckingIn(false);
      }
    },
    [onGuestUpdated, scrollResultOnMobile]
  );

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setVerifyError(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setCameraError("La caméra n'est pas prise en charge par ce navigateur (HTTPS requis).");
      return;
    }

    stopCamera();
    const sessionId = cameraSessionRef.current;
    setCameraStarting(true);

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
      } catch (err) {
        const errName =
          typeof err === "object" && err !== null && "name" in err
            ? (err as { name?: string }).name
            : "";
        if (errName === "OverconstrainedError") {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } else {
          throw err;
        }
      }

      if (sessionId !== cameraSessionRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        setCameraStarting(false);
        setCameraError("Impossible d'initialiser l'aperçu vidéo.");
        return;
      }

      streamRef.current = stream;
      video.srcObject = stream;
      await video.play().catch(() => {});

      if (sessionId !== cameraSessionRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      setCameraStarting(false);
      setCameraActive(true);
      isScanningRef.current = true;
      lastScanTimeRef.current = 0;

      const scanFrame = (timestamp: number) => {
        if (!isScanningRef.current || sessionId !== cameraSessionRef.current) {
          return;
        }

        const currentVideo = videoRef.current;
        const canvas = canvasRef.current;

        if (
          currentVideo &&
          canvas &&
          currentVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
          currentVideo.videoWidth > 0 &&
          currentVideo.videoHeight > 0
        ) {
          if (timestamp - lastScanTimeRef.current >= 150) {
            lastScanTimeRef.current = timestamp;

            const vw = currentVideo.videoWidth;
            const vh = currentVideo.videoHeight;
            const scale = Math.min(1, 960 / Math.max(vw, vh));
            const width = Math.max(1, Math.round(vw * scale));
            const height = Math.max(1, Math.round(vh * scale));

            if (canvas.width !== width || canvas.height !== height) {
              canvas.width = width;
              canvas.height = height;
            }

            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(currentVideo, 0, 0, width, height);
              const imageData = ctx.getImageData(0, 0, width, height);
              const decoded = jsQR(imageData.data, width, height, {
                inversionAttempts: "attemptBoth",
              });

              if (decoded && decoded.data) {
                stopCamera();
                void verifyCode(decoded.data, false, "Caméra en direct");
                return;
              }
            }
          }
        }

        rafIdRef.current = window.requestAnimationFrame(scanFrame);
      };

      rafIdRef.current = window.requestAnimationFrame(scanFrame);
    } catch (err) {
      if (sessionId === cameraSessionRef.current) {
        setCameraStarting(false);
        setCameraActive(false);
        setCameraError(getCameraErrorMessage(err));
      }
    }
  }, [stopCamera, verifyCode]);

  const handleImageFile = useCallback(
    async (file: File) => {
      if (cameraActive || cameraStarting) {
        stopCamera();
      }
      setImageError(null);
      setVerifyError(null);
      setUploadedFileName(file.name);
      setImageDecoding(true);

      try {
        const img = await loadImageFromFile(file);
        const decodedData = decodeQrFromImageElement(img);
        if (!decodedData) {
          setImageError(
            "Aucun QR code n'a été détecté dans cette image. Assurez-vous que le passe PNG est net ou utilisez la saisie manuelle."
          );
          return;
        }
        await verifyCode(decodedData, false, "Image PNG");
      } catch (err) {
        setImageError(
          err instanceof Error
            ? err.message
            : "Impossible d'analyser cette image. Essayez un autre fichier."
        );
      } finally {
        setImageDecoding(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    },
    [cameraActive, cameraStarting, stopCamera, verifyCode]
  );

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleImageFile(file);
    }
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleImageFile(file);
    }
  };

  const handleManualSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (cameraActive || cameraStarting) {
      stopCamera();
    }
    setImageError(null);
    void verifyCode(manualInput, false, "Saisie manuelle");
  };

  const handleReset = () => {
    setResult(null);
    setVerifyError(null);
    setImageError(null);
    setCameraError(null);
    setManualInput("");
    setUploadedFileName(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const bannerConfig = result ? getBannerStyle(result.status) : null;
  const returnedGuest = result?.guest ?? null;

  return (
    <div className="glass rounded-2xl p-5 sm:p-7 border border-white/70">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-outline-variant/30">
        <div>
          <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">
            Contrôle d&apos;entrée &amp; Test
          </p>
          <h2 className="font-display text-2xl font-bold text-plum mt-0.5">
            Scanner &amp; Vérifier un Passe QR
          </h2>
        </div>
        {result && (
          <button
            type="button"
            onClick={handleReset}
            className="self-start sm:self-auto px-4 py-2 rounded-full text-xs font-semibold font-sans border border-lilac/70 text-plum hover:bg-rose/10 transition-colors cursor-pointer"
          >
            Nouveau scan
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: 3 verification methods */}
        <div className="lg:col-span-7 space-y-5">
          {/* Method 1: Live Camera */}
          <div className="rounded-xl bg-white/75 border border-outline-variant/40 p-4 sm:p-5 shadow-petal-shadow">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-plum flex items-center gap-2">
                  <span className="text-primary">
                    <IconCamera />
                  </span>
                  1. Caméra en direct
                </h3>
                <p className="font-sans text-xs text-on-surface-variant mt-0.5">
                  Pointez la caméra vers le QR code du téléphone ou du passe imprimé.
                </p>
              </div>
              {cameraActive || cameraStarting ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-4 py-2 rounded-full text-xs font-semibold font-sans bg-error/10 text-error border border-error/30 hover:bg-error/15 transition-colors cursor-pointer"
                >
                  Arrêter la caméra
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="px-4 py-2 rounded-full text-xs font-semibold font-sans text-white transition-all cursor-pointer inline-flex items-center gap-2 shadow-petal-shadow hover:opacity-95"
                  style={{ background: "linear-gradient(135deg, #DB779B, #984063)" }}
                >
                  <IconCamera />
                  Démarrer la caméra
                </button>
              )}
            </div>

            {cameraError && (
              <div className="mb-3 p-3 rounded-xl bg-error/10 border border-error/25 text-error font-sans text-xs">
                {cameraError}
              </div>
            )}

            <div
              className={`relative rounded-xl overflow-hidden bg-[#22191C] transition-all ${
                cameraActive || cameraStarting ? "aspect-video w-full" : "hidden"
              }`}
            >
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {/* Targeting guide */}
              {cameraActive && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-48 h-48 sm:w-56 sm:h-56 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(34,25,28,0.38)] relative">
                    <span className="absolute -top-0.5 -left-0.5 w-6 h-6 border-t-4 border-l-4 border-rose rounded-tl-xl" />
                    <span className="absolute -top-0.5 -right-0.5 w-6 h-6 border-t-4 border-r-4 border-rose rounded-tr-xl" />
                    <span className="absolute -bottom-0.5 -left-0.5 w-6 h-6 border-b-4 border-l-4 border-rose rounded-bl-xl" />
                    <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 border-b-4 border-r-4 border-rose rounded-br-xl" />
                  </div>
                </div>
              )}
              {cameraStarting && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/90 font-sans text-xs bg-[#22191C]/80">
                  <IconSpinner size={24} />
                  <span>Activation de la caméra...</span>
                </div>
              )}
            </div>

            {/* Hidden frame capture canvas */}
            <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
          </div>

          {/* Method 2: PNG / Image upload */}
          <div className="rounded-xl bg-white/75 border border-outline-variant/40 p-4 sm:p-5 shadow-petal-shadow">
            <h3 className="font-display text-lg font-semibold text-plum mb-1">
              2. Tester via image PNG (Passe téléchargé)
            </h3>
            <p className="font-sans text-xs text-on-surface-variant mb-3">
              Importez le passe PNG téléchargé depuis le RSVP ou toute capture contenant le QR code.
            </p>

            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-5 text-center transition-all cursor-pointer ${
                dragActive
                  ? "border-primary bg-rose/10"
                  : "border-lilac/70 bg-[#FFF8F8]/80 hover:border-rose hover:bg-rose/5"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileInputChange}
                className="sr-only"
              />
              <span className="w-10 h-10 rounded-full bg-rose/15 text-primary flex items-center justify-center">
                {imageDecoding ? <IconSpinner size={20} /> : <IconUpload />}
              </span>
              <span className="font-sans text-sm font-semibold text-plum">
                {imageDecoding ? "Analyse du QR code en cours..." : "Importer un passe PNG / image QR"}
              </span>
              <span className="font-sans text-xs text-on-surface-variant">
                {uploadedFileName
                  ? `Dernier fichier : ${uploadedFileName}`
                  : "Cliquez pour choisir une image ou glissez-déposez ici"}
              </span>
            </label>

            {imageError && (
              <div className="mt-3 p-3 rounded-xl bg-error/10 border border-error/25 text-error font-sans text-xs">
                {imageError}
              </div>
            )}
          </div>

          {/* Method 3: Manual input */}
          <div className="rounded-xl bg-white/75 border border-outline-variant/40 p-4 sm:p-5 shadow-petal-shadow">
            <h3 className="font-display text-lg font-semibold text-plum mb-1">
              3. Vérification manuelle (Code / JSON)
            </h3>
            <p className="font-sans text-xs text-on-surface-variant mb-3">
              Saisissez le code court (ex. <code className="font-mono text-plum">A1B2C3D4</code> ou{" "}
              <code className="font-mono text-plum">#A1B2C3D4</code>), l&apos;UUID complet ou le JSON brut du QR.
            </p>

            <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Ex: A1B2C3D4, #A1B2C3D4, UUID ou JSON..."
                className="flex-1 rounded-xl border border-outline-variant/70 bg-white px-4 py-2.5 font-mono text-sm text-on-surface placeholder:font-sans placeholder:text-outline focus:border-plum focus:outline-none"
              />
              <button
                type="submit"
                disabled={verifying || !manualInput.trim()}
                className="px-5 py-2.5 rounded-xl font-sans text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: "linear-gradient(135deg, #86437E, #984063)" }}
              >
                {verifying ? <IconSpinner size={16} /> : <IconSearch />}
                Vérifier
              </button>
            </form>
          </div>
        </div>

        {/* Right column: Verification Result Card */}
        <div ref={resultCardRef} className="lg:col-span-5">
          <div className="rounded-2xl bg-white/85 border border-outline-variant/50 p-5 sm:p-6 shadow-glass min-h-[320px] flex flex-col justify-between">
            {verifyError && (
              <div className="mb-4 p-3.5 rounded-xl bg-error/10 border border-error/25 text-error font-sans text-xs font-medium">
                {verifyError}
              </div>
            )}

            {verifying && !result ? (
              <div className="flex-1 flex flex-col items-center justify-center py-12 text-center gap-3 text-plum">
                <IconSpinner size={28} />
                <p className="font-sans text-sm font-medium">Vérification du passe en cours...</p>
              </div>
            ) : result && bannerConfig ? (
              <div className="space-y-5">
                {/* Status Banner */}
                <div className={`rounded-xl border p-4 flex items-start gap-3 ${bannerConfig.wrapperClass}`}>
                  <span className="mt-0.5 flex-shrink-0">{bannerConfig.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-display text-lg font-bold leading-snug">
                        {bannerConfig.title}
                      </p>
                      <span className="font-sans text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/60 text-on-surface-variant">
                        {result.source}
                      </span>
                    </div>
                    {result.status === "already_checked_in" && returnedGuest?.checkedInAt && (
                      <p className="font-sans text-xs font-semibold mt-1">
                        Enregistré le {formatFrenchDateTime(returnedGuest.checkedInAt)}
                      </p>
                    )}
                    {result.message && (
                      <p className="font-sans text-xs mt-1 opacity-90">{result.message}</p>
                    )}
                  </div>
                </div>

                {/* Guest Details */}
                {returnedGuest && (
                  <div className="rounded-xl bg-[#FFF8F8] border border-lilac/40 p-4 sm:p-5 space-y-4">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <span className="font-sans text-[11px] uppercase tracking-wider text-on-surface-variant font-semibold">
                          Invité(e)
                        </span>
                        <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-plum/10 text-plum font-semibold">
                          #{returnedGuest.guestCode.slice(0, 8).toUpperCase()}
                        </span>
                      </div>
                      <h4 className="font-display text-2xl sm:text-3xl font-bold text-plum leading-tight">
                        {returnedGuest.firstName} {returnedGuest.lastName}
                      </h4>
                    </div>

                    {/* Prominent Table Highlight */}
                    <div
                      className={`rounded-xl p-3.5 border flex items-center justify-between gap-3 ${
                        returnedGuest.tableNumber
                          ? "bg-plum/10 border-plum/30"
                          : "bg-amber-50 border-amber-300/70"
                      }`}
                    >
                      <span className="font-sans text-xs uppercase tracking-wider font-semibold text-on-surface-variant">
                        Table attribuée
                      </span>
                      <span
                        className={`font-display text-xl font-bold ${
                          returnedGuest.tableNumber ? "text-plum" : "text-amber-800"
                        }`}
                      >
                        {returnedGuest.tableNumber ? `Table : ${returnedGuest.tableNumber}` : "À assigner"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="rounded-lg bg-white/80 border border-outline-variant/40 px-3 py-2.5">
                        <p className="font-sans text-[10px] uppercase tracking-wider text-on-surface-variant">
                          Formule
                        </p>
                        <p className="font-sans text-sm font-semibold text-on-surface mt-0.5">
                          {returnedGuest.guestType === "couple"
                            ? `Couple · ${returnedGuest.guestCount || 2} places`
                            : `Seul(e) · ${returnedGuest.guestCount || 1} place${(returnedGuest.guestCount || 1) > 1 ? "s" : ""}`}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white/80 border border-outline-variant/40 px-3 py-2.5">
                        <p className="font-sans text-[10px] uppercase tracking-wider text-on-surface-variant">
                          Téléphone
                        </p>
                        <p className="font-sans text-sm font-semibold text-on-surface mt-0.5 break-all">
                          {returnedGuest.phone}
                        </p>
                      </div>
                    </div>

                    {returnedGuest.email && (
                      <p className="font-sans text-xs text-on-surface-variant">
                        Email : <span className="font-medium text-on-surface">{returnedGuest.email}</span>
                      </p>
                    )}
                  </div>
                )}

                {/* Check-in Action & Reset */}
                <div className="flex flex-col gap-2.5 pt-1">
                  {result.status === "valid" && returnedGuest && (
                    <button
                      type="button"
                      disabled={checkingIn}
                      onClick={() => void verifyCode(returnedGuest.guestCode, true, result.source)}
                      className="w-full py-3.5 px-5 rounded-full font-sans text-sm font-bold text-white shadow-glass transition-all cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-60"
                      style={{ background: "linear-gradient(135deg, #6F8B3D, #4F6F28)" }}
                    >
                      {checkingIn ? (
                        <>
                          <IconSpinner size={18} />
                          Validation en cours...
                        </>
                      ) : (
                        <>✓ Valider l&apos;entrée (Check-in)</>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleReset}
                    className="w-full py-2.5 px-5 rounded-full font-sans text-xs font-semibold border border-lilac text-plum hover:bg-rose/10 transition-colors cursor-pointer"
                  >
                    Nouveau scan
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4">
                <div className="w-14 h-14 rounded-2xl bg-rose/10 border border-rose/25 text-plum flex items-center justify-center mb-4">
                  <IconQr />
                </div>
                <p className="font-display text-xl font-semibold text-plum mb-1.5">
                  En attente d&apos;un passe
                </p>
                <p className="font-sans text-xs text-on-surface-variant max-w-xs leading-relaxed">
                  Démarrez la caméra, importez un passe PNG ou saisissez un code invité pour afficher la fiche et valider l&apos;entrée.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function getBannerStyle(status: VerifyStatus) {
  switch (status) {
    case "valid":
      return {
        title: "Passe valide",
        wrapperClass: "bg-[#92A87E]/15 border-[#92A87E]/50 text-[#3f5231]",
        icon: <IconCheckCircle />,
      };
    case "checked_in":
      return {
        title: "Entrée validée !",
        wrapperClass: "bg-emerald-50 border-emerald-400 text-emerald-800",
        icon: <IconCheckCircle />,
      };
    case "already_checked_in":
      return {
        title: "Déjà enregistré à l'entrée",
        wrapperClass: "bg-amber-50 border-amber-400 text-amber-800",
        icon: <IconAlertTriangle />,
      };
    case "not_attending":
      return {
        title: "Invité marqué absent",
        wrapperClass: "bg-red-50 border-red-300 text-red-800",
        icon: <IconXCircle />,
      };
    case "ambiguous":
      return {
        title: "Code ambigu",
        wrapperClass: "bg-red-50 border-red-300 text-red-800",
        icon: <IconAlertTriangle />,
      };
    case "not_found":
    default:
      return {
        title: "Passe introuvable",
        wrapperClass: "bg-red-50 border-red-300 text-red-800",
        icon: <IconXCircle />,
      };
  }
}
