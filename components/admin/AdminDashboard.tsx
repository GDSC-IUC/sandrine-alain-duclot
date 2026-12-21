"use client";

import {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
  type FormEvent,
} from "react";
import Link from "next/link";
import QrScannerPanel, {
  type AdminGuest,
  type AdminStats,
  type AdminGuestbookEntry,
} from "./QrScannerPanel";

// ─── Types ────────────────────────────────────────────────────
type AuthState = "checking" | "unauthenticated" | "authenticated";
type DashboardTab = "guests" | "roster" | "scanner" | "guestbook";
type GuestFilter = "all" | "confirmed" | "declined" | "unassigned" | "checked_in";
type RosterFilter = "all" | "pending" | "confirmed" | "declined";
type ToastVariant = "success" | "error" | "info";

interface AdminToast {
  id: string;
  variant: ToastVariant;
  title: string;
  message?: string;
}

interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface AuthStatusResponse {
  authenticated?: boolean;
  configured?: boolean;
  error?: string;
}

interface GuestsApiResponse {
  guests?: AdminGuest[];
  stats?: AdminStats;
  error?: string;
}

interface GuestMutationResponse {
  success?: boolean;
  guest?: AdminGuest;
  error?: string;
}

interface GuestbookApiResponse {
  entries?: AdminGuestbookEntry[];
  total?: number;
  error?: string;
}

interface AdminInvitedGuest {
  _id: string;
  fullName: string;
  invitationType: "single" | "couple";
  maxSeats: number;
  tableName: string;
  rsvpStatus: "pending" | "confirmed" | "declined";
  rsvpGuestId: string | null;
}

interface AdminTableSummary {
  tableName: string;
  totalSeats: number;
  totalInvitations: number;
  confirmedSeats: number;
  pendingSeats: number;
  declinedSeats: number;
}

interface AdminInvitedSummary {
  totalTables: number;
  totalInvitations: number;
  totalSeats: number;
  confirmedInvitations: number;
  declinedInvitations: number;
  pendingInvitations: number;
}

interface InvitedApiResponse {
  invited?: AdminInvitedGuest[];
  tables?: AdminTableSummary[];
  summary?: AdminInvitedSummary;
  error?: string;
}

// ─── Helpers ──────────────────────────────────────────────────
const EMPTY_STATS: AdminStats = {
  totalResponses: 0,
  confirmedCount: 0,
  totalExpectedGuests: 0,
  declinedCount: 0,
  assignedTablesCount: 0,
  checkedInCount: 0,
  checkedInPeople: 0,
};

const EMPTY_INVITED_SUMMARY: AdminInvitedSummary = {
  totalTables: 0,
  totalInvitations: 0,
  totalSeats: 0,
  confirmedInvitations: 0,
  declinedInvitations: 0,
  pendingInvitations: 0,
};

function computeTableSummaries(invited: AdminInvitedGuest[]): AdminTableSummary[] {
  const map = new Map<string, AdminTableSummary>();

  for (const item of invited) {
    const tableName = item.tableName.trim() || "Sans table";
    const existing = map.get(tableName) ?? {
      tableName,
      totalSeats: 0,
      totalInvitations: 0,
      confirmedSeats: 0,
      pendingSeats: 0,
      declinedSeats: 0,
    };
    const seats =
      item.maxSeats > 0 ? item.maxSeats : item.invitationType === "couple" ? 2 : 1;

    existing.totalSeats += seats;
    existing.totalInvitations += 1;
    if (item.rsvpStatus === "confirmed") {
      existing.confirmedSeats += seats;
    } else if (item.rsvpStatus === "declined") {
      existing.declinedSeats += seats;
    } else {
      existing.pendingSeats += seats;
    }

    map.set(tableName, existing);
  }

  return Array.from(map.values()).sort((a, b) =>
    a.tableName.localeCompare(b.tableName, "fr")
  );
}

function computeInvitedSummary(
  invited: AdminInvitedGuest[],
  tables: AdminTableSummary[]
): AdminInvitedSummary {
  let totalSeats = 0;
  let confirmedInvitations = 0;
  let declinedInvitations = 0;
  let pendingInvitations = 0;

  for (const item of invited) {
    const seats =
      item.maxSeats > 0 ? item.maxSeats : item.invitationType === "couple" ? 2 : 1;
    totalSeats += seats;
    if (item.rsvpStatus === "confirmed") {
      confirmedInvitations += 1;
    } else if (item.rsvpStatus === "declined") {
      declinedInvitations += 1;
    } else {
      pendingInvitations += 1;
    }
  }

  return {
    totalTables: tables.length,
    totalInvitations: invited.length,
    totalSeats,
    confirmedInvitations,
    declinedInvitations,
    pendingInvitations,
  };
}

function getGuestId(guest: AdminGuest): string {
  return guest.id ?? guest._id ?? guest.guestCode;
}

function getEntryId(entry: AdminGuestbookEntry): string {
  return entry.id ?? entry._id ?? "";
}

function computeStats(guests: AdminGuest[]): AdminStats {
  let confirmedCount = 0;
  let totalExpectedGuests = 0;
  let declinedCount = 0;
  let assignedTablesCount = 0;
  let checkedInCount = 0;
  let checkedInPeople = 0;

  for (const g of guests) {
    const seats =
      typeof g.guestCount === "number" && g.guestCount > 0
        ? g.guestCount
        : g.guestType === "couple"
          ? 2
          : 1;

    if (g.attending) {
      confirmedCount += 1;
      totalExpectedGuests += seats;
      if (g.tableNumber && g.tableNumber.trim().length > 0) {
        assignedTablesCount += 1;
      }
    } else {
      declinedCount += 1;
    }

    if (g.checkedIn) {
      checkedInCount += 1;
      checkedInPeople += seats;
    }
  }

  return {
    totalResponses: guests.length,
    confirmedCount,
    totalExpectedGuests,
    declinedCount,
    assignedTablesCount,
    checkedInCount,
    checkedInPeople,
  };
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatTimeOnly(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function escapeCsvCell(value: string): string {
  const sanitized = value.replace(/\r?\n/g, " ").replace(/"/g, '""');
  return `"${sanitized}"`;
}

// ─── Icons ────────────────────────────────────────────────────
function IconEye({ off = false }: { off?: boolean }) {
  if (off) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function IconRefresh({ spinning = false }: { spinning?: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={spinning ? "animate-spin" : ""}
    >
      <polyline points="23 4 23 10 17 10" />
      <polyline points="1 20 1 14 7 14" />
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
    </svg>
  );
}

function IconDownload() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function IconQrSmall() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3z" />
      <path d="M17 17h4v4h-4z" />
    </svg>
  );
}

function IconTrash({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

function IconSearch() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function IconCopy() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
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

function IconCheckCircle({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function IconAlertCircle({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

function IconInfoCircle({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  );
}

// ─── Main Component ───────────────────────────────────────────
export default function AdminDashboard() {
  const [authState, setAuthState] = useState<AuthState>("checking");
  const [adminConfigured, setAdminConfigured] = useState(true);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [guests, setGuests] = useState<AdminGuest[]>([]);
  const [stats, setStats] = useState<AdminStats>(EMPTY_STATS);
  const [guestbookEntries, setGuestbookEntries] = useState<AdminGuestbookEntry[]>([]);
  const [invitedGuests, setInvitedGuests] = useState<AdminInvitedGuest[]>([]);
  const [tableSummaries, setTableSummaries] = useState<AdminTableSummary[]>([]);
  const [invitedSummary, setInvitedSummary] = useState<AdminInvitedSummary>(EMPTY_INVITED_SUMMARY);
  const [invitedError, setInvitedError] = useState<string | null>(null);

  const [loadingData, setLoadingData] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<AdminToast[]>([]);
  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const toastSeqRef = useRef(0);

  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<DashboardTab>("guests");
  const [searchQuery, setSearchQuery] = useState("");
  const [guestFilter, setGuestFilter] = useState<GuestFilter>("all");
  const [rosterSearch, setRosterSearch] = useState("");
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>("all");
  const [selectedTableFilter, setSelectedTableFilter] = useState<string>("all");

  // Inline table drafts & status per guest ID
  const [tableDrafts, setTableDrafts] = useState<Record<string, string>>({});
  const [savingTableIds, setSavingTableIds] = useState<Record<string, boolean>>({});
  const [savedTableIds, setSavedTableIds] = useState<Record<string, boolean>>({});
  const [togglingCheckInIds, setTogglingCheckInIds] = useState<Record<string, boolean>>({});
  const [deletingGuestIds, setDeletingGuestIds] = useState<Record<string, boolean>>({});
  const [selectedGuestIds, setSelectedGuestIds] = useState<string[]>([]);
  const [bulkDeletingGuests, setBulkDeletingGuests] = useState(false);
  const [deletingEntryIds, setDeletingEntryIds] = useState<Record<string, boolean>>({});
  const [selectedEntryIds, setSelectedEntryIds] = useState<string[]>([]);
  const [bulkDeletingEntries, setBulkDeletingEntries] = useState(false);

  // QR Preview Modal
  const [previewGuest, setPreviewGuest] = useState<AdminGuest | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (variant: ToastVariant, title: string, message?: string) => {
      const id = `${Date.now()}-${(toastSeqRef.current += 1)}`;
      const nextToast: AdminToast = { id, variant, title, message };
      setToasts((prev) => [nextToast, ...prev].slice(0, 4));
      const timer = window.setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3800);
      toastTimersRef.current.set(id, timer);
    },
    []
  );

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const handleUnauthorized = useCallback(() => {
    setAuthState("unauthenticated");
    setAuthError("Votre session a expiré. Veuillez vous reconnecter.");
    setInvitedGuests([]);
    setTableSummaries([]);
    setInvitedSummary(EMPTY_INVITED_SUMMARY);
    setInvitedError(null);
    setSelectedEntryIds([]);
    setSelectedGuestIds([]);
    setPreviewGuest(null);
    setConfirmDialog(null);
    pushToast("error", "Session expirée", "Veuillez vous reconnecter.");
  }, [pushToast]);

  const loadDashboardData = useCallback(
    async (options?: { silent?: boolean; notifySuccess?: boolean }) => {
      const silent = options?.silent ?? false;
      const notifySuccess = options?.notifySuccess ?? false;
      if (silent) {
        setRefreshing(true);
      } else {
        setLoadingData(true);
      }
      setDataError(null);

      try {
        const [guestsRes, guestbookRes, invitedRes] = await Promise.all([
          fetch("/api/admin/guests", { cache: "no-store" }),
          fetch("/api/admin/guestbook", { cache: "no-store" }),
          fetch("/api/admin/invited", { cache: "no-store" }).catch(() => null),
        ]);

        if (
          guestsRes.status === 401 ||
          guestbookRes.status === 401 ||
          invitedRes?.status === 401
        ) {
          handleUnauthorized();
          return;
        }

        const guestsJson = (await guestsRes.json()) as GuestsApiResponse;
        const guestbookJson = (await guestbookRes.json()) as GuestbookApiResponse;

        if (!guestsRes.ok) {
          throw new Error(guestsJson.error ?? "Impossible de charger la liste des invités.");
        }
        if (!guestbookRes.ok) {
          throw new Error(guestbookJson.error ?? "Impossible de charger le Livre d'Or.");
        }

        const nextGuests = guestsJson.guests ?? [];
        const nextEntries = guestbookJson.entries ?? [];
        setGuests(nextGuests);
        setStats(guestsJson.stats ?? computeStats(nextGuests));
        setSelectedGuestIds((prev) => {
          if (prev.length === 0) return prev;
          const validIds = new Set(
            nextGuests.map(getGuestId).filter((id) => id.length > 0)
          );
          return Array.from(new Set(prev.filter((id) => validIds.has(id))));
        });
        setGuestbookEntries(nextEntries);
        setSelectedEntryIds((prev) => {
          if (prev.length === 0) return prev;
          const validIds = new Set(
            nextEntries.map(getEntryId).filter((id) => id.length > 0)
          );
          return Array.from(new Set(prev.filter((id) => validIds.has(id))));
        });

        let invitedLoadFailed = false;
        if (invitedRes && invitedRes.ok) {
          try {
            const invitedJson = (await invitedRes.json()) as InvitedApiResponse;
            const nextInvited = Array.isArray(invitedJson.invited)
              ? invitedJson.invited
              : [];
            const nextTables =
              Array.isArray(invitedJson.tables) && invitedJson.tables.length > 0
                ? invitedJson.tables
                : computeTableSummaries(nextInvited);
            const nextSummary =
              invitedJson.summary ?? computeInvitedSummary(nextInvited, nextTables);
            const validTableNames = new Set<string>([
              ...nextTables.map((t) => t.tableName.trim() || "Sans table"),
              ...nextInvited.map((g) => g.tableName.trim() || "Sans table"),
            ]);

            setInvitedGuests(nextInvited);
            setTableSummaries(nextTables);
            setInvitedSummary(nextSummary);
            setInvitedError(null);
            setSelectedTableFilter((prev) =>
              prev === "all" || validTableNames.has(prev) ? prev : "all"
            );
          } catch {
            invitedLoadFailed = true;
            setInvitedGuests([]);
            setTableSummaries([]);
            setInvitedSummary(EMPTY_INVITED_SUMMARY);
            setInvitedError("Réponse invalide lors du chargement de la liste officielle.");
          }
        } else if (invitedRes && invitedRes.status === 404) {
          setInvitedGuests([]);
          setTableSummaries([]);
          setInvitedSummary(EMPTY_INVITED_SUMMARY);
          setInvitedError(null);
          setSelectedTableFilter("all");
        } else {
          invitedLoadFailed = true;
          setInvitedGuests([]);
          setTableSummaries([]);
          setInvitedSummary(EMPTY_INVITED_SUMMARY);
          setInvitedError("Impossible de charger la liste officielle des tables pour le moment.");
          setSelectedTableFilter("all");
        }

        if (notifySuccess) {
          if (invitedLoadFailed) {
            pushToast(
              "error",
              "Liste des tables indisponible",
              "Les invités ont été actualisés, mais la liste officielle n'a pas pu être chargée."
            );
          } else {
            pushToast(
              "success",
              "Données actualisées",
              "La liste des invités et des tables est à jour."
            );
          }
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Erreur lors du chargement des données.";
        setDataError(message);
        pushToast("error", "Erreur de chargement", message);
      } finally {
        setLoadingData(false);
        setRefreshing(false);
      }
    },
    [handleUnauthorized, pushToast]
  );

  // Initial auth check
  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const res = await fetch("/api/admin/auth", { cache: "no-store" });
        const json = (await res.json()) as AuthStatusResponse;
        if (!active) return;

        if (typeof json.configured === "boolean") {
          setAdminConfigured(json.configured);
        }

        if (res.ok && json.authenticated) {
          setAuthState("authenticated");
          await loadDashboardData();
        } else {
          setAuthState("unauthenticated");
        }
      } catch {
        if (!active) return;
        setAuthState("unauthenticated");
        setAuthError("Impossible de vérifier la session administrateur.");
      }
    })();

    return () => {
      active = false;
    };
  }, [loadDashboardData]);

  // Close confirm dialog on Escape
  useEffect(() => {
    if (!confirmDialog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !confirmLoading) {
        setConfirmDialog(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmDialog, confirmLoading]);

  // Close QR modal on Escape
  useEffect(() => {
    if (!previewGuest || confirmDialog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPreviewGuest(null);
        setCopiedCode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewGuest, confirmDialog]);

  const handleConfirmDialogAction = async () => {
    if (!confirmDialog || confirmLoading) return;
    setConfirmLoading(true);
    try {
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!password.trim()) {
      const msg = "Veuillez saisir le mot de passe administrateur.";
      setAuthError(msg);
      pushToast("error", "Champ requis", msg);
      return;
    }

    setLoginLoading(true);
    setAuthError(null);

    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || json.success === false) {
        const msg = json.error ?? "Mot de passe incorrect.";
        setAuthError(msg);
        pushToast("error", "Connexion impossible", msg);
        return;
      }

      setPassword("");
      setAuthState("authenticated");
      pushToast(
        "success",
        "Connexion réussie",
        "Bienvenue dans l'espace administrateur."
      );
      await loadDashboardData();
    } catch {
      const msg = "Erreur réseau lors de la connexion.";
      setAuthError(msg);
      pushToast("error", "Connexion impossible", msg);
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/admin/auth", { method: "DELETE" });
    } catch {
      // Clear local state regardless
    }
    setAuthState("unauthenticated");
    setGuests([]);
    setStats(EMPTY_STATS);
    setGuestbookEntries([]);
    setInvitedGuests([]);
    setTableSummaries([]);
    setInvitedSummary(EMPTY_INVITED_SUMMARY);
    setInvitedError(null);
    setRosterSearch("");
    setRosterFilter("all");
    setSelectedTableFilter("all");
    setSelectedGuestIds([]);
    setBulkDeletingGuests(false);
    setSelectedEntryIds([]);
    setBulkDeletingEntries(false);
    setTableDrafts({});
    setPreviewGuest(null);
    setConfirmDialog(null);
    setDataError(null);
    setAuthError(null);
    pushToast(
      "info",
      "Déconnexion effectuée",
      "Votre session administrateur est fermée."
    );
  };

  const mergeUpdatedGuest = useCallback((updatedGuest: AdminGuest) => {
    const updatedId = getGuestId(updatedGuest);
    setGuests((prev) => {
      const idx = prev.findIndex(
        (g) => getGuestId(g) === updatedId || g.guestCode === updatedGuest.guestCode
      );
      const next =
        idx >= 0
          ? prev.map((g, i) => (i === idx ? { ...g, ...updatedGuest } : g))
          : [updatedGuest, ...prev];
      setStats(computeStats(next));
      return next;
    });
  }, []);

  const handleScannerGuestUpdated = useCallback(
    (updatedGuest: AdminGuest) => {
      mergeUpdatedGuest(updatedGuest);
      void loadDashboardData({ silent: true });
    },
    [loadDashboardData, mergeUpdatedGuest]
  );

  const handleSaveTable = async (guest: AdminGuest) => {
    const id = getGuestId(guest);
    const rawDraft = id in tableDrafts ? tableDrafts[id] : (guest.tableNumber ?? "");
    const trimmed = rawDraft.trim();
    const nextTable = trimmed.length > 0 ? trimmed : null;

    setSavingTableIds((prev) => ({ ...prev, [id]: true }));
    setDataError(null);

    try {
      const res = await fetch(`/api/admin/guests/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableNumber: nextTable }),
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      const json = (await res.json()) as GuestMutationResponse;
      if (!res.ok || !json.guest) {
        throw new Error(json.error ?? "Impossible d'enregistrer la table.");
      }

      mergeUpdatedGuest(json.guest);
      setTableDrafts((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      setSavedTableIds((prev) => ({ ...prev, [id]: true }));
      window.setTimeout(() => {
        setSavedTableIds((prev) => {
          const copy = { ...prev };
          delete copy[id];
          return copy;
        });
      }, 2200);
      const guestLabel = `${json.guest.firstName} ${json.guest.lastName}`;
      pushToast(
        "success",
        "Table enregistrée",
        nextTable
          ? `Table ${nextTable} attribuée à ${guestLabel}.`
          : `Table retirée pour ${guestLabel}.`
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Erreur lors de la mise à jour de la table.";
      setDataError(message);
      pushToast("error", "Erreur d'enregistrement", message);
    } finally {
      setSavingTableIds((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    }
  };

  const handleToggleCheckIn = async (guest: AdminGuest) => {
    const id = getGuestId(guest);
    setTogglingCheckInIds((prev) => ({ ...prev, [id]: true }));
    setDataError(null);

    try {
      const res = await fetch(`/api/admin/guests/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkedIn: !guest.checkedIn }),
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      const json = (await res.json()) as GuestMutationResponse;
      if (!res.ok || !json.guest) {
        throw new Error(json.error ?? "Impossible de modifier le statut check-in.");
      }

      mergeUpdatedGuest(json.guest);
      pushToast(
        "success",
        "Check-in mis à jour",
        json.guest.checkedIn
          ? `${json.guest.firstName} ${json.guest.lastName} marqué(e) arrivé(e).`
          : `Check-in annulé pour ${json.guest.firstName} ${json.guest.lastName}.`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Erreur lors du check-in.";
      setDataError(message);
      pushToast("error", "Erreur check-in", message);
    } finally {
      setTogglingCheckInIds((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    }
  };

  const executeDeleteGuest = async (guest: AdminGuest) => {
    const id = getGuestId(guest);
    setDeletingGuestIds((prev) => ({ ...prev, [id]: true }));
    setDataError(null);

    try {
      const res = await fetch(`/api/admin/guests/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error ?? "Impossible de supprimer cet invité.");
      }

      setGuests((prev) => {
        const next = prev.filter((g) => getGuestId(g) !== id);
        setStats(computeStats(next));
        return next;
      });
      setSelectedGuestIds((prev) => prev.filter((selectedId) => selectedId !== id));
      setTableDrafts((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      if (previewGuest && getGuestId(previewGuest) === id) {
        setPreviewGuest(null);
      }
      pushToast(
        "success",
        "Suppression effectuée",
        `${guest.firstName} ${guest.lastName} supprimé(e).`
      );
      void loadDashboardData({ silent: true });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Erreur lors de la suppression.";
      setDataError(message);
      pushToast("error", "Erreur de suppression", message);
    } finally {
      setDeletingGuestIds((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    }
  };

  const handleDeleteGuest = (guest: AdminGuest) => {
    if (bulkDeletingGuests) return;
    setConfirmDialog({
      title: "Supprimer cette confirmation ?",
      description: `La fiche de ${guest.firstName} ${guest.lastName} sera supprimée définitivement et son invitation reviendra au statut « En attente ».`,
      confirmLabel: "Supprimer",
      danger: true,
      onConfirm: () => executeDeleteGuest(guest),
    });
  };

  const executeDeleteGuestbookEntry = async (entry: AdminGuestbookEntry) => {
    const id = getEntryId(entry);
    if (!id) return;

    setDeletingEntryIds((prev) => ({ ...prev, [id]: true }));
    setDataError(null);

    try {
      const res = await fetch(`/api/admin/guestbook/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error ?? "Impossible de supprimer ce message.");
      }

      setGuestbookEntries((prev) => prev.filter((item) => getEntryId(item) !== id));
      setSelectedEntryIds((prev) => prev.filter((selectedId) => selectedId !== id));
      pushToast(
        "success",
        "Livre d'Or mis à jour",
        `Message de ${entry.authorName} supprimé.`
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Erreur lors de la suppression du vœu.";
      setDataError(message);
      pushToast("error", "Erreur de suppression", message);
    } finally {
      setDeletingEntryIds((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    }
  };

  const handleDeleteGuestbookEntry = (entry: AdminGuestbookEntry) => {
    if (bulkDeletingEntries) return;
    const id = getEntryId(entry);
    if (!id) return;
    setConfirmDialog({
      title: "Supprimer ce message ?",
      description: `Le message de ${entry.authorName} sera définitivement retiré du Livre d'Or.`,
      confirmLabel: "Supprimer",
      danger: true,
      onConfirm: () => executeDeleteGuestbookEntry(entry),
    });
  };

  const allEntryIds = useMemo(
    () =>
      Array.from(
        new Set(guestbookEntries.map(getEntryId).filter((id) => id.length > 0))
      ),
    [guestbookEntries]
  );

  const selectedEntryIdSet = useMemo(
    () => new Set(selectedEntryIds),
    [selectedEntryIds]
  );

  const selectedCount = selectedEntryIds.length;
  const allEntriesSelected =
    allEntryIds.length > 0 && selectedEntryIds.length === allEntryIds.length;

  const handleToggleEntrySelection = (id: string) => {
    if (!id || bulkDeletingEntries) return;
    setSelectedEntryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllEntries = () => {
    if (bulkDeletingEntries || allEntryIds.length === 0) return;
    setSelectedEntryIds(allEntriesSelected ? [] : allEntryIds);
  };

  const executeBulkDeleteSelectedEntries = async () => {
    if (selectedEntryIds.length === 0 || bulkDeletingEntries) return;

    const idsToDelete = [...selectedEntryIds];
    setBulkDeletingEntries(true);
    setDataError(null);

    try {
      let totalRemoved = 0;

      for (let i = 0; i < idsToDelete.length; i += 500) {
        const chunk = idsToDelete.slice(i, i + 500);
        const res = await fetch("/api/admin/guestbook", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: chunk }),
        });

        if (res.status === 401) {
          handleUnauthorized();
          return;
        }

        const json = (await res.json().catch(() => ({}))) as {
          success?: boolean;
          deletedCount?: number;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(
            json.error ?? "Impossible de supprimer les messages sélectionnés."
          );
        }

        const chunkSet = new Set(chunk);
        setGuestbookEntries((prev) =>
          prev.filter((item) => !chunkSet.has(getEntryId(item)))
        );
        setSelectedEntryIds((prev) =>
          prev.filter((selectedId) => !chunkSet.has(selectedId))
        );
        totalRemoved +=
          typeof json.deletedCount === "number" ? json.deletedCount : chunk.length;
      }

      setSelectedEntryIds([]);
      pushToast(
        "success",
        "Livre d'Or mis à jour",
        `${totalRemoved} message${totalRemoved > 1 ? "s" : ""} supprimé${totalRemoved > 1 ? "s" : ""} du Livre d'Or.`
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Erreur lors de la suppression groupée des messages.";
      setDataError(message);
      pushToast("error", "Erreur de suppression", message);
    } finally {
      setBulkDeletingEntries(false);
    }
  };

  const handleBulkDeleteSelectedEntries = () => {
    if (selectedEntryIds.length === 0 || bulkDeletingEntries) return;
    const count = selectedEntryIds.length;
    setConfirmDialog({
      title: `Supprimer ${count} message${count > 1 ? "s" : ""} ?`,
      description: `Vous êtes sur le point de supprimer ${count} message${count > 1 ? "s" : ""} sélectionné${count > 1 ? "s" : ""} du Livre d'Or. Cette action est irréversible.`,
      confirmLabel: `Supprimer la sélection (${count})`,
      danger: true,
      onConfirm: executeBulkDeleteSelectedEntries,
    });
  };

  const executeDeleteAllGuestbookEntries = async () => {
    if (guestbookEntries.length === 0 || bulkDeletingEntries) return;

    const totalCount = guestbookEntries.length;
    setBulkDeletingEntries(true);
    setDataError(null);

    try {
      const res = await fetch("/api/admin/guestbook", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deleteAll: true }),
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        deletedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(
          json.error ?? "Impossible de supprimer tous les messages."
        );
      }

      setGuestbookEntries([]);
      setSelectedEntryIds([]);

      const removedCount =
        typeof json.deletedCount === "number" ? json.deletedCount : totalCount;
      pushToast(
        "success",
        "Livre d'Or mis à jour",
        `Livre d'Or vidé (${removedCount} message${removedCount > 1 ? "s" : ""} supprimé${removedCount > 1 ? "s" : ""}).`
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Erreur lors de la suppression de tous les messages.";
      setDataError(message);
      pushToast("error", "Erreur de suppression", message);
    } finally {
      setBulkDeletingEntries(false);
    }
  };

  const handleDeleteAllGuestbookEntries = () => {
    if (guestbookEntries.length === 0 || bulkDeletingEntries) return;
    const totalCount = guestbookEntries.length;
    setConfirmDialog({
      title: "Vider le Livre d'Or ?",
      description:
        totalCount === 1
          ? "Le seul message (1) du Livre d'Or sera supprimé définitivement. Cette action est irréversible."
          : `Tous les ${totalCount} messages du Livre d'Or seront supprimés définitivement. Cette action est irréversible.`,
      confirmLabel: "Tout supprimer",
      danger: true,
      onConfirm: executeDeleteAllGuestbookEntries,
    });
  };

  const filterCounts = useMemo(() => {
    let confirmed = 0;
    let declined = 0;
    let unassigned = 0;
    let checkedIn = 0;
    for (const g of guests) {
      if (g.attending) {
        confirmed += 1;
        if (!g.tableNumber || g.tableNumber.trim() === "") {
          unassigned += 1;
        }
      } else {
        declined += 1;
      }
      if (g.checkedIn) {
        checkedIn += 1;
      }
    }
    return {
      all: guests.length,
      confirmed,
      declined,
      unassigned,
      checkedIn,
    };
  }, [guests]);

  const filteredGuests = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const cleanQuery = query.startsWith("#") ? query.slice(1) : query;

    return guests.filter((g) => {
      if (guestFilter === "confirmed" && !g.attending) return false;
      if (guestFilter === "declined" && g.attending) return false;
      if (guestFilter === "unassigned" && (!g.attending || Boolean(g.tableNumber && g.tableNumber.trim()))) {
        return false;
      }
      if (guestFilter === "checked_in" && !g.checkedIn) return false;

      if (!cleanQuery) return true;

      const haystack = [
        g.firstName,
        g.lastName,
        `${g.firstName} ${g.lastName}`,
        g.phone,
        g.email ?? "",
        g.tableNumber ?? "",
        g.guestCode,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(cleanQuery);
    });
  }, [guests, guestFilter, searchQuery]);

  const visibleGuestIds = useMemo(
    () =>
      Array.from(
        new Set(filteredGuests.map(getGuestId).filter((id) => id.length > 0))
      ),
    [filteredGuests]
  );

  const selectedGuestIdSet = useMemo(
    () => new Set(selectedGuestIds),
    [selectedGuestIds]
  );

  const selectedGuestCount = selectedGuestIds.length;
  const allVisibleGuestsSelected =
    visibleGuestIds.length > 0 &&
    visibleGuestIds.every((id) => selectedGuestIdSet.has(id));

  const handleToggleGuestSelection = (id: string) => {
    if (!id || bulkDeletingGuests) return;
    setSelectedGuestIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllVisibleGuests = () => {
    if (bulkDeletingGuests || visibleGuestIds.length === 0) return;
    if (allVisibleGuestsSelected) {
      const visibleSet = new Set(visibleGuestIds);
      setSelectedGuestIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedGuestIds((prev) =>
        Array.from(new Set([...prev, ...visibleGuestIds]))
      );
    }
  };

  const executeBulkDeleteSelectedGuests = async () => {
    if (selectedGuestIds.length === 0 || bulkDeletingGuests) return;

    const idsToDelete = [...selectedGuestIds];
    setBulkDeletingGuests(true);
    setDataError(null);

    try {
      let totalRemoved = 0;

      for (let i = 0; i < idsToDelete.length; i += 500) {
        const chunk = idsToDelete.slice(i, i + 500);
        const res = await fetch("/api/admin/guests", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: chunk }),
        });

        if (res.status === 401) {
          handleUnauthorized();
          return;
        }

        const json = (await res.json().catch(() => ({}))) as {
          success?: boolean;
          deletedCount?: number;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(
            json.error ?? "Impossible de supprimer les invités sélectionnés."
          );
        }

        const chunkSet = new Set(chunk);
        setGuests((prev) => {
          const next = prev.filter((item) => !chunkSet.has(getGuestId(item)));
          setStats(computeStats(next));
          return next;
        });
        setSelectedGuestIds((prev) =>
          prev.filter((selectedId) => !chunkSet.has(selectedId))
        );
        setTableDrafts((prev) => {
          const copy = { ...prev };
          for (const deletedId of chunk) {
            delete copy[deletedId];
          }
          return copy;
        });
        setPreviewGuest((prev) =>
          prev && chunkSet.has(getGuestId(prev)) ? null : prev
        );
        totalRemoved +=
          typeof json.deletedCount === "number" ? json.deletedCount : chunk.length;
      }

      setSelectedGuestIds([]);
      pushToast(
        "success",
        "Suppression effectuée",
        `${totalRemoved} confirmation${totalRemoved > 1 ? "s" : ""} supprimée${totalRemoved > 1 ? "s" : ""}. Les invitations associées ont été remises en attente.`
      );
      void loadDashboardData({ silent: true });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Erreur lors de la suppression groupée des invités.";
      setDataError(message);
      pushToast("error", "Erreur de suppression", message);
    } finally {
      setBulkDeletingGuests(false);
    }
  };

  const handleBulkDeleteSelectedGuests = () => {
    if (selectedGuestIds.length === 0 || bulkDeletingGuests) return;
    const count = selectedGuestIds.length;
    setConfirmDialog({
      title: `Supprimer ${count} invité${count > 1 ? "s" : ""} ?`,
      description: `Vous êtes sur le point de supprimer ${count} confirmation${count > 1 ? "s" : ""} sélectionnée${count > 1 ? "s" : ""}. Les invitations correspondantes reviendront au statut « En attente » dans Liste & Tables.`,
      confirmLabel: `Supprimer la sélection (${count})`,
      danger: true,
      onConfirm: executeBulkDeleteSelectedGuests,
    });
  };

  const executeDeleteAllGuests = async () => {
    if (guests.length === 0 || bulkDeletingGuests) return;

    const totalCount = guests.length;
    setBulkDeletingGuests(true);
    setDataError(null);

    try {
      const res = await fetch("/api/admin/guests", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deleteAll: true }),
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        deletedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(
          json.error ?? "Impossible de supprimer toutes les confirmations."
        );
      }

      setGuests([]);
      setSelectedGuestIds([]);
      setTableDrafts({});
      setStats(EMPTY_STATS);
      setPreviewGuest(null);

      const removedCount =
        typeof json.deletedCount === "number" ? json.deletedCount : totalCount;
      pushToast(
        "success",
        "Suppression effectuée",
        `Toutes les confirmations (${removedCount}) ont été supprimées et les invitations remises en attente.`
      );
      void loadDashboardData({ silent: true });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Erreur lors de la suppression de tous les invités.";
      setDataError(message);
      pushToast("error", "Erreur de suppression", message);
    } finally {
      setBulkDeletingGuests(false);
    }
  };

  const handleDeleteAllGuests = () => {
    if (guests.length === 0 || bulkDeletingGuests) return;
    const totalCount = guests.length;
    setConfirmDialog({
      title: "Supprimer toutes les confirmations ?",
      description:
        totalCount === 1
          ? "La seule confirmation (1) sera supprimée définitivement et son invitation sera remise au statut « En attente » dans Liste & Tables."
          : `Toutes les ${totalCount} confirmations seront supprimées définitivement et toutes les invitations seront remises au statut « En attente » dans Liste & Tables. Cette action est irréversible.`,
      confirmLabel: "Tout supprimer",
      danger: true,
      onConfirm: executeDeleteAllGuests,
    });
  };

  const rosterFilterCounts = useMemo(() => {
    let pending = 0;
    let confirmed = 0;
    let declined = 0;

    for (const g of invitedGuests) {
      if (g.rsvpStatus === "confirmed") {
        confirmed += 1;
      } else if (g.rsvpStatus === "declined") {
        declined += 1;
      } else {
        pending += 1;
      }
    }

    return {
      all: invitedGuests.length,
      pending,
      confirmed,
      declined,
    };
  }, [invitedGuests]);

  const rosterTableOptions = useMemo(() => {
    const names = new Set<string>();
    for (const t of tableSummaries) {
      names.add(t.tableName.trim() || "Sans table");
    }
    for (const g of invitedGuests) {
      names.add(g.tableName.trim() || "Sans table");
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, "fr"));
  }, [tableSummaries, invitedGuests]);

  const filteredTableGroups = useMemo(() => {
    const query = rosterSearch.trim().toLowerCase();
    const summaryMap = new Map<string, AdminTableSummary>();
    for (const t of tableSummaries) {
      summaryMap.set(t.tableName.trim() || "Sans table", t);
    }

    const guestsByTable = new Map<string, AdminInvitedGuest[]>();
    for (const g of invitedGuests) {
      const tableName = g.tableName.trim() || "Sans table";
      const list = guestsByTable.get(tableName) ?? [];
      list.push(g);
      guestsByTable.set(tableName, list);
    }

    const tableNames = Array.from(
      new Set([...summaryMap.keys(), ...guestsByTable.keys()])
    ).sort((a, b) => a.localeCompare(b, "fr"));

    const hasFilters = Boolean(query) || rosterFilter !== "all";

    return tableNames
      .filter((tableName) =>
        selectedTableFilter === "all" ? true : tableName === selectedTableFilter
      )
      .map((tableName) => {
        const allGuests = guestsByTable.get(tableName) ?? [];
        const matchingGuests = allGuests.filter((g) => {
          if (rosterFilter !== "all" && g.rsvpStatus !== rosterFilter) {
            return false;
          }
          if (!query) return true;
          return (
            g.fullName.toLowerCase().includes(query) ||
            tableName.toLowerCase().includes(query)
          );
        });

        const summary =
          summaryMap.get(tableName) ??
          computeTableSummaries(allGuests)[0] ?? {
            tableName,
            totalSeats: 0,
            totalInvitations: 0,
            confirmedSeats: 0,
            pendingSeats: 0,
            declinedSeats: 0,
          };

        return {
          summary,
          guests: matchingGuests,
        };
      })
      .filter((group) => {
        if (!hasFilters) return true;
        if (group.guests.length > 0) return true;
        return (
          rosterFilter === "all" &&
          Boolean(query) &&
          group.summary.tableName.toLowerCase().includes(query)
        );
      });
  }, [
    invitedGuests,
    tableSummaries,
    rosterSearch,
    rosterFilter,
    selectedTableFilter,
  ]);

  const handleExportCsv = () => {
    const headers = [
      "Prénom",
      "Nom",
      "Type",
      "Places",
      "Téléphone",
      "Email",
      "Présent",
      "Table",
      "Check-in",
      "Code",
      "Date RSVP",
    ];

    const rows = filteredGuests.map((g) => [
      g.firstName,
      g.lastName,
      g.guestType === "couple" ? "Couple" : "Seul(e)",
      String(g.guestCount || (g.guestType === "couple" ? 2 : 1)),
      g.phone,
      g.email ?? "",
      g.attending ? "Oui" : "Non",
      g.tableNumber ?? "",
      g.checkedIn
        ? g.checkedInAt
          ? `Arrivé (${formatShortDate(g.checkedInAt)} ${formatTimeOnly(g.checkedInAt)})`
          : "Arrivé"
        : "En attente",
      g.guestCode,
      formatShortDate(g.createdAt),
    ]);

    const csvBody = [
      headers.map(escapeCsvCell).join(";"),
      ...rows.map((row) => row.map(escapeCsvCell).join(";")),
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + csvBody], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "invites-mariage-sandrine-alain.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    pushToast(
      "success",
      "Export CSV téléchargé",
      `${filteredGuests.length} fiche${filteredGuests.length > 1 ? "s" : ""} exportée${filteredGuests.length > 1 ? "s" : ""}.`
    );
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
      pushToast(
        "success",
        "Code copié",
        `Code #${code.slice(0, 8).toUpperCase()} copié dans le presse-papiers.`
      );
    } catch {
      pushToast(
        "error",
        "Copie impossible",
        "Impossible d'accéder au presse-papiers."
      );
    }
  };

  // ── Checking Session State ──
  if (authState === "checking") {
    return (
      <div className="relative z-10 min-h-screen bg-[#FFF8F8] flex items-center justify-center px-5">
        <div className="glass rounded-2xl p-8 text-center max-w-sm w-full">
          <div
            className="w-14 h-14 rounded-full mx-auto mb-4 flex items-center justify-center font-display font-bold text-white text-lg shadow-glass"
            style={{ background: "linear-gradient(135deg, #DB779B, #86437E)" }}
          >
            S&amp;AD
          </div>
          <div className="flex items-center justify-center gap-2 text-plum font-sans text-sm">
            <IconSpinner size={18} />
            <span>Vérification de la session...</span>
          </div>
        </div>
        <ToastViewport toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // ── Login Gate ──
  if (authState === "unauthenticated") {
    return (
      <div className="relative z-10 min-h-screen bg-[#FFF8F8] flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-md glass rounded-2xl p-7 sm:p-9 border border-white/80 shadow-glass-lg">
          <div className="text-center mb-7">
            <div
              className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center font-display font-bold text-white text-xl shadow-glass"
              style={{ background: "linear-gradient(135deg, #DB779B, #86437E)" }}
            >
              S&amp;AD
            </div>
            <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.25em] text-primary mb-2">
              Accès réservé aux mariés
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-plum leading-snug">
              Espace Admin — Sandrine &amp; Alain Duclot
            </h1>
          </div>

          {!adminConfigured && (
            <div className="mb-5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 font-sans text-xs leading-relaxed">
              Le mot de passe administrateur (<code className="font-mono">ADMIN_PASSWORD</code>) n&apos;est pas encore configuré côté serveur.
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label
                htmlFor="admin-password"
                className="block font-sans text-xs font-semibold uppercase tracking-wider text-on-surface-variant mb-2"
              >
                Mot de passe
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Entrez le mot de passe"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-outline-variant bg-white/90 px-4 py-3 pr-11 font-sans text-sm text-on-surface focus:border-plum focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-plum p-1 cursor-pointer"
                >
                  <IconEye off={showPassword} />
                </button>
              </div>
            </div>

            {authError && (
              <div className="p-3 rounded-xl bg-error/10 border border-error/25 text-error font-sans text-xs font-medium">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="btn-primary w-full justify-center py-3 text-sm disabled:opacity-60"
            >
              {loginLoading ? (
                <>
                  <IconSpinner size={17} />
                  Connexion...
                </>
              ) : (
                "Se connecter"
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-outline-variant/30 text-center">
            <Link
              href="/"
              className="font-sans text-xs font-semibold text-plum hover:text-primary transition-colors"
            >
              ← Retour au site du mariage
            </Link>
          </div>
        </div>
        <ToastViewport toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // ── Authenticated Dashboard ──
  return (
    <div className="relative z-10 min-h-screen bg-[#FFF8F8] text-on-surface pb-16">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#FFF8F8]/90 backdrop-blur-md border-b border-outline-variant/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center font-display font-bold text-white text-sm shadow-petal-shadow flex-shrink-0"
              style={{ background: "linear-gradient(135deg, #DB779B, #86437E)" }}
            >
              S&amp;AD
            </div>
            <div>
              <h1 className="font-display text-lg sm:text-xl font-bold text-plum leading-tight">
                Administration du Mariage
              </h1>
              <p className="font-sans text-[11px] text-on-surface-variant">
                Sandrine &amp; Alain Duclot · 23 Janvier 2027
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="px-3.5 py-2 rounded-full font-sans text-xs font-semibold border border-lilac/70 text-plum hover:bg-rose/10 transition-colors"
            >
              Voir le site
            </Link>
            <button
              type="button"
              onClick={() =>
                void loadDashboardData({ silent: true, notifySuccess: true })
              }
              disabled={
                refreshing ||
                loadingData ||
                bulkDeletingEntries ||
                bulkDeletingGuests
              }
              className="px-3.5 py-2 rounded-full font-sans text-xs font-semibold border border-outline-variant/80 bg-white/80 text-on-surface hover:border-plum transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <IconRefresh spinning={refreshing || loadingData} />
              Actualiser
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-3.5 py-2 rounded-full font-sans text-xs font-semibold bg-plum/10 text-plum hover:bg-plum/20 transition-colors cursor-pointer"
            >
              Déconnexion
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Global Alerts */}
        {dataError && (
          <div className="p-4 rounded-xl bg-error/10 border border-error/25 text-error font-sans text-sm flex items-center justify-between gap-3">
            <span>{dataError}</span>
            <button
              type="button"
              onClick={() => setDataError(null)}
              className="text-xs font-semibold underline cursor-pointer"
            >
              Fermer
            </button>
          </div>
        )}

        {/* Stats Strip (6 cards) */}
        <section aria-label="Statistiques générales" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          <StatCard label="Réponses totales" value={String(stats.totalResponses)} />
          <StatCard
            label="Confirmés"
            value={String(stats.confirmedCount)}
            subtitle={`${stats.totalExpectedGuests} personne${stats.totalExpectedGuests > 1 ? "s" : ""} attendue${stats.totalExpectedGuests > 1 ? "s" : ""}`}
            accent="sage"
          />
          <StatCard label="Absents" value={String(stats.declinedCount)} accent="rose" />
          <StatCard
            label="Tables attribuées"
            value={`${stats.assignedTablesCount} / ${stats.confirmedCount}`}
            accent="plum"
          />
          <StatCard
            label="Arrivés / Check-in"
            value={String(stats.checkedInCount)}
            subtitle={`${stats.checkedInPeople} personne${stats.checkedInPeople > 1 ? "s" : ""}`}
            accent="emerald"
          />
          <StatCard
            label="Vœux Livre d'Or"
            value={String(guestbookEntries.length)}
            accent="plum"
          />
        </section>

        {/* Navigation Tabs */}
        <nav aria-label="Sections d'administration" className="flex flex-wrap items-center gap-2 border-b border-outline-variant/40 pb-3">
          <TabButton
            active={activeTab === "guests"}
            onClick={() => setActiveTab("guests")}
            label="Invités & Tables"
            count={guests.length}
          />
          <TabButton
            active={activeTab === "roster"}
            onClick={() => setActiveTab("roster")}
            label="Liste & Tables"
            count={invitedSummary.totalInvitations}
          />
          <TabButton
            active={activeTab === "scanner"}
            onClick={() => setActiveTab("scanner")}
            label="Scanner / Tester QR"
          />
          <TabButton
            active={activeTab === "guestbook"}
            onClick={() => setActiveTab("guestbook")}
            label="Livre d'Or"
            count={guestbookEntries.length}
          />
        </nav>

        {/* Loading skeleton */}
        {loadingData ? (
          <div className="glass rounded-2xl p-12 text-center">
            <div className="inline-flex items-center gap-2.5 text-plum font-sans text-sm font-medium">
              <IconSpinner size={20} />
              <span>Chargement des données du mariage...</span>
            </div>
          </div>
        ) : activeTab === "guests" ? (
          /* ── TAB 1: INVITÉS & TABLES ── */
          <section className="space-y-4">
            {/* Toolbar */}
            <div className="glass rounded-2xl p-4 sm:p-5 border border-white/75 space-y-4">
              <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
                {/* Search */}
                <div className="relative flex-1 max-w-md">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-outline pointer-events-none">
                    <IconSearch />
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher nom, téléphone, email, table ou code..."
                    className="w-full rounded-xl border border-outline-variant/70 bg-white/90 pl-10 pr-9 py-2.5 font-sans text-sm text-on-surface placeholder:text-outline focus:border-plum focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Effacer la recherche"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-plum text-xs font-bold cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* CSV Export */}
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={filteredGuests.length === 0}
                  className="px-4 py-2.5 rounded-full font-sans text-xs font-semibold text-white inline-flex items-center justify-center gap-2 shadow-petal-shadow transition-opacity cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed self-start md:self-auto"
                  style={{ background: "linear-gradient(135deg, #86437E, #984063)" }}
                >
                  <IconDownload />
                  Exporter CSV ({filteredGuests.length})
                </button>
              </div>

              {/* Filter Pills */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: "all", label: "Tous", count: filterCounts.all },
                    { key: "confirmed", label: "Confirmés", count: filterCounts.confirmed },
                    { key: "declined", label: "Absents", count: filterCounts.declined },
                    { key: "unassigned", label: "Sans table", count: filterCounts.unassigned },
                    { key: "checked_in", label: "Arrivés", count: filterCounts.checkedIn },
                  ] as const
                ).map((pill) => {
                  const isActive = guestFilter === pill.key;
                  return (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => setGuestFilter(pill.key)}
                      className={`px-3.5 py-1.5 rounded-full font-sans text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 border ${
                        isActive
                          ? "bg-plum text-white border-plum shadow-petal-shadow"
                          : "bg-white/75 text-on-surface-variant border-outline-variant/60 hover:border-rose hover:text-plum"
                      }`}
                    >
                      <span>{pill.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                          isActive ? "bg-white/20 text-white" : "bg-surface-container text-plum"
                        }`}
                      >
                        {pill.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Bulk Selection & Deletion Bar */}
              {guests.length > 0 && (
                <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-outline-variant/30">
                  <label
                    className={`px-3.5 py-2 rounded-full font-sans text-xs font-semibold border transition-colors inline-flex items-center gap-2 select-none ${
                      bulkDeletingGuests || visibleGuestIds.length === 0
                        ? "opacity-50 cursor-not-allowed bg-white/75 border-outline-variant/60 text-on-surface-variant"
                        : allVisibleGuestsSelected
                          ? "bg-plum/10 border-plum/50 text-plum cursor-pointer"
                          : "bg-white/85 border-outline-variant/80 text-on-surface hover:border-plum hover:text-plum cursor-pointer"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={allVisibleGuestsSelected}
                      disabled={bulkDeletingGuests || visibleGuestIds.length === 0}
                      onChange={handleToggleSelectAllVisibleGuests}
                      className="h-4 w-4 rounded border-outline-variant text-plum accent-[#86437E] cursor-pointer disabled:cursor-not-allowed"
                    />
                    <span>
                      {allVisibleGuestsSelected
                        ? "Tout désélectionner"
                        : "Tout sélectionner"}
                      {selectedGuestCount > 0 &&
                        ` (${selectedGuestCount}/${guests.length})`}
                    </span>
                  </label>

                  {selectedGuestCount > 0 && (
                    <button
                      type="button"
                      disabled={bulkDeletingGuests}
                      onClick={handleBulkDeleteSelectedGuests}
                      className="px-3.5 py-2 rounded-full font-sans text-xs font-semibold text-white bg-error hover:bg-error/90 shadow-petal-shadow transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {bulkDeletingGuests ? <IconSpinner size={13} /> : <IconTrash />}
                      <span>Supprimer la sélection ({selectedGuestCount})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={bulkDeletingGuests}
                    onClick={handleDeleteAllGuests}
                    className="px-3.5 py-2 rounded-full font-sans text-xs font-semibold text-error border border-red-200 bg-red-50/70 hover:bg-red-100/80 hover:border-red-300 transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {bulkDeletingGuests ? <IconSpinner size={13} /> : <IconTrash />}
                    <span>Tout supprimer</span>
                  </button>
                </div>
              )}
            </div>

            {filteredGuests.length === 0 ? (
              <div className="glass rounded-2xl p-10 text-center border border-white/75">
                <p className="font-display text-lg text-plum font-semibold mb-1">
                  Aucun invité trouvé
                </p>
                <p className="font-sans text-xs text-on-surface-variant">
                  Modifiez votre recherche ou les filtres sélectionnés.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden lg:block glass rounded-2xl border border-white/75 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-outline-variant/40 bg-[#FAEAED]/70 font-sans text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                          <th className="py-3.5 pl-4 pr-2 w-10">
                            <input
                              type="checkbox"
                              checked={allVisibleGuestsSelected}
                              disabled={
                                bulkDeletingGuests || visibleGuestIds.length === 0
                              }
                              onChange={handleToggleSelectAllVisibleGuests}
                              aria-label={
                                allVisibleGuestsSelected
                                  ? "Désélectionner tous les invités visibles"
                                  : "Sélectionner tous les invités visibles"
                              }
                              className="h-4 w-4 rounded border-outline-variant text-plum accent-[#86437E] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            />
                          </th>
                          <th className="py-3.5 px-4">Invité</th>
                          <th className="py-3.5 px-4">Contact</th>
                          <th className="py-3.5 px-4">Statut</th>
                          <th className="py-3.5 px-4">Table</th>
                          <th className="py-3.5 px-4">Check-in</th>
                          <th className="py-3.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/30 bg-white/55 font-sans text-sm">
                        {filteredGuests.map((guest) => {
                          const id = getGuestId(guest);
                          const shortCode = guest.guestCode.slice(0, 8).toUpperCase();
                          const draftValue =
                            id in tableDrafts ? tableDrafts[id] : (guest.tableNumber ?? "");
                          const isSavingTable = Boolean(savingTableIds[id]);
                          const isSavedTable = Boolean(savedTableIds[id]);
                          const isToggling = Boolean(togglingCheckInIds[id]);
                          const isDeleting = Boolean(deletingGuestIds[id]);
                          const isSelected = Boolean(id) && selectedGuestIdSet.has(id);

                          return (
                            <tr
                              key={id}
                              className={`transition-colors ${
                                isSelected
                                  ? "bg-rose/10 hover:bg-rose/15"
                                  : "hover:bg-[#FFF0F2]/60"
                              }`}
                            >
                              {/* Checkbox */}
                              <td className="py-3.5 pl-4 pr-2 align-top">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  disabled={!id || bulkDeletingGuests || isDeleting}
                                  onChange={() => handleToggleGuestSelection(id)}
                                  aria-label={`Sélectionner ${guest.firstName} ${guest.lastName}`}
                                  className="mt-1 h-4 w-4 rounded border-outline-variant text-plum accent-[#86437E] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                />
                              </td>
                              {/* Name + Badge + Short Code */}
                              <td className="py-3.5 px-4 align-top">
                                <div className="font-display font-bold text-plum text-base leading-snug">
                                  {guest.firstName} {guest.lastName}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                      guest.guestType === "couple"
                                        ? "bg-rose/15 text-primary"
                                        : "bg-lilac/25 text-plum"
                                    }`}
                                  >
                                    {guest.guestType === "couple"
                                      ? `Couple ×${guest.guestCount || 2}`
                                      : "Seul(e)"}
                                  </span>
                                  <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant border border-outline-variant/40">
                                    #{shortCode}
                                  </span>
                                </div>
                              </td>

                              {/* Contact */}
                              <td className="py-3.5 px-4 align-top">
                                <p className="text-sm font-medium text-on-surface">{guest.phone}</p>
                                {guest.email && (
                                  <p className="text-xs text-on-surface-variant mt-0.5 break-all">
                                    {guest.email}
                                  </p>
                                )}
                                <p className="text-[11px] text-outline mt-0.5">
                                  RSVP : {formatShortDate(guest.createdAt)}
                                </p>
                              </td>

                              {/* Statut */}
                              <td className="py-3.5 px-4 align-top">
                                {guest.attending ? (
                                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-[#92A87E]/15 text-[#4b613b] border border-[#92A87E]/35">
                                    Confirmé
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-error border border-red-200">
                                    Absent
                                  </span>
                                )}
                              </td>

                              {/* Inline Table Assignment */}
                              <td className="py-3.5 px-4 align-top">
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={draftValue}
                                    onChange={(e) =>
                                      setTableDrafts((prev) => ({
                                        ...prev,
                                        [id]: e.target.value,
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        void handleSaveTable(guest);
                                      }
                                    }}
                                    placeholder="Ex: Table 1"
                                    aria-label={`Table pour ${guest.firstName} ${guest.lastName}`}
                                    className={`w-28 rounded-lg border px-2.5 py-1.5 text-xs bg-white focus:outline-none transition-colors ${
                                      isSavedTable
                                        ? "border-emerald-500 ring-1 ring-emerald-300"
                                        : "border-outline-variant/80 focus:border-plum"
                                    }`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => void handleSaveTable(guest)}
                                    disabled={isSavingTable}
                                    title="Enregistrer la table"
                                    aria-label={`Enregistrer la table pour ${guest.firstName} ${guest.lastName}`}
                                    className="w-8 h-8 rounded-lg bg-plum/10 text-plum hover:bg-plum hover:text-white font-bold text-xs flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    {isSavingTable ? <IconSpinner size={13} /> : "✓"}
                                  </button>
                                </div>
                                {isSavedTable && (
                                  <p className="text-[11px] font-semibold text-emerald-700 mt-1">
                                    Enregistré
                                  </p>
                                )}
                              </td>

                              {/* Check-in Toggle */}
                              <td className="py-3.5 px-4 align-top">
                                <button
                                  type="button"
                                  disabled={isToggling}
                                  onClick={() => void handleToggleCheckIn(guest)}
                                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 border disabled:opacity-50 ${
                                    guest.checkedIn
                                      ? "bg-emerald-50 text-emerald-800 border-emerald-400 hover:bg-emerald-100"
                                      : "bg-white text-on-surface-variant border-outline-variant/80 hover:border-plum hover:text-plum"
                                  }`}
                                >
                                  {isToggling && <IconSpinner size={12} />}
                                  {guest.checkedIn ? "Arrivé ✓" : "En attente"}
                                </button>
                                {guest.checkedIn && guest.checkedInAt && (
                                  <p className="text-[10px] text-emerald-700 mt-1">
                                    {formatTimeOnly(guest.checkedInAt)}
                                  </p>
                                )}
                              </td>

                              {/* Actions */}
                              <td className="py-3.5 px-4 align-top text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCopiedCode(false);
                                      setPreviewGuest(guest);
                                    }}
                                    title="Aperçu QR code"
                                    className="px-2.5 py-1.5 rounded-lg border border-lilac/70 bg-white/80 text-plum hover:bg-rose/10 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                  >
                                    <IconQrSmall />
                                    QR
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDeleting || bulkDeletingGuests}
                                    onClick={() => handleDeleteGuest(guest)}
                                    title="Supprimer cet invité"
                                    aria-label={`Supprimer ${guest.firstName} ${guest.lastName}`}
                                    className="p-2 rounded-lg border border-red-200 bg-white/80 text-error hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    {isDeleting ? <IconSpinner size={14} /> : <IconTrash />}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Mobile & Tablet Stacked Cards */}
                <div className="lg:hidden space-y-3.5">
                  {filteredGuests.map((guest) => {
                    const id = getGuestId(guest);
                    const shortCode = guest.guestCode.slice(0, 8).toUpperCase();
                    const draftValue =
                      id in tableDrafts ? tableDrafts[id] : (guest.tableNumber ?? "");
                    const isSavingTable = Boolean(savingTableIds[id]);
                    const isSavedTable = Boolean(savedTableIds[id]);
                    const isToggling = Boolean(togglingCheckInIds[id]);
                    const isDeleting = Boolean(deletingGuestIds[id]);
                    const isSelected = Boolean(id) && selectedGuestIdSet.has(id);

                    return (
                      <div
                        key={id}
                        className={`glass rounded-2xl p-4 border space-y-3.5 transition-all ${
                          isSelected
                            ? "border-plum/60 ring-1 ring-plum/20 bg-rose/5"
                            : "border-white/75"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={!id || bulkDeletingGuests || isDeleting}
                              onChange={() => handleToggleGuestSelection(id)}
                              aria-label={`Sélectionner ${guest.firstName} ${guest.lastName}`}
                              className="mt-1 h-4 w-4 flex-shrink-0 rounded border-outline-variant text-plum accent-[#86437E] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            />
                            <div className="min-w-0">
                              <h3 className="font-display text-lg font-bold text-plum leading-snug">
                                {guest.firstName} {guest.lastName}
                              </h3>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                    guest.guestType === "couple"
                                      ? "bg-rose/15 text-primary"
                                      : "bg-lilac/25 text-plum"
                                  }`}
                                >
                                  {guest.guestType === "couple"
                                    ? `Couple ×${guest.guestCount || 2}`
                                    : "Seul(e)"}
                                </span>
                                <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant border border-outline-variant/40">
                                  #{shortCode}
                                </span>
                              </div>
                            </div>
                          </div>

                          {guest.attending ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-[#92A87E]/15 text-[#4b613b] border border-[#92A87E]/35 flex-shrink-0">
                              Confirmé
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-error border border-red-200 flex-shrink-0">
                              Absent
                            </span>
                          )}
                        </div>

                        <div className="font-sans text-xs text-on-surface-variant space-y-0.5">
                          <p className="font-medium text-on-surface">{guest.phone}</p>
                          {guest.email && <p className="break-all">{guest.email}</p>}
                          <p className="text-[11px] text-outline">
                            RSVP : {formatShortDate(guest.createdAt)}
                          </p>
                        </div>

                        {/* Inline Table Assignment */}
                        <div className="pt-2 border-t border-outline-variant/30">
                          <label className="block font-sans text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant mb-1.5">
                            Table attribuée
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={draftValue}
                              onChange={(e) =>
                                setTableDrafts((prev) => ({
                                  ...prev,
                                  [id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void handleSaveTable(guest);
                                }
                              }}
                              placeholder="Ex: Table 1"
                              className={`flex-1 rounded-xl border px-3 py-2 text-xs bg-white focus:outline-none ${
                                isSavedTable
                                  ? "border-emerald-500 ring-1 ring-emerald-300"
                                  : "border-outline-variant/80 focus:border-plum"
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveTable(guest)}
                              disabled={isSavingTable}
                              title="Enregistrer la table"
                              className="px-3.5 py-2 rounded-xl bg-plum/10 text-plum hover:bg-plum hover:text-white font-bold text-xs flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {isSavingTable ? <IconSpinner size={14} /> : "✓"}
                            </button>
                          </div>
                          {isSavedTable && (
                            <p className="text-[11px] font-semibold text-emerald-700 mt-1">
                              Table enregistrée
                            </p>
                          )}
                        </div>

                        {/* Action bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            disabled={isToggling}
                            onClick={() => void handleToggleCheckIn(guest)}
                            className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 border disabled:opacity-50 ${
                              guest.checkedIn
                                ? "bg-emerald-50 text-emerald-800 border-emerald-400"
                                : "bg-white text-on-surface-variant border-outline-variant/80"
                            }`}
                          >
                            {isToggling && <IconSpinner size={12} />}
                            {guest.checkedIn ? "Arrivé ✓" : "En attente"}
                          </button>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setCopiedCode(false);
                                setPreviewGuest(guest);
                              }}
                              className="px-3 py-2 rounded-xl border border-lilac/70 bg-white/85 text-plum text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <IconQrSmall />
                              Aperçu QR
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting || bulkDeletingGuests}
                              onClick={() => handleDeleteGuest(guest)}
                              aria-label={`Supprimer ${guest.firstName} ${guest.lastName}`}
                              className="p-2 rounded-xl border border-red-200 bg-white/85 text-error cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {isDeleting ? <IconSpinner size={14} /> : <IconTrash />}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        ) : activeTab === "roster" ? (
          /* ── TAB 2: LISTE & TABLES ── */
          <section className="space-y-4">
            {/* Summary header */}
            <div className="glass rounded-2xl p-5 border border-white/75 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">
                    Plan de salle &amp; liste officielle
                  </p>
                  <h2 className="font-display text-2xl font-bold text-plum">
                    Liste &amp; Tables
                  </h2>
                  <p className="font-sans text-xs sm:text-sm text-on-surface-variant mt-1">
                    {invitedSummary.totalTables} table{invitedSummary.totalTables > 1 ? "s" : ""} ·{" "}
                    {invitedSummary.totalSeats} place{invitedSummary.totalSeats > 1 ? "s" : ""} prévue{invitedSummary.totalSeats > 1 ? "s" : ""} ·{" "}
                    {invitedSummary.totalInvitations} invitation{invitedSummary.totalInvitations > 1 ? "s" : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1.5 rounded-full font-sans text-xs font-semibold bg-[#92A87E]/15 text-[#4b613b] border border-[#92A87E]/35">
                    {invitedSummary.confirmedInvitations} confirmée{invitedSummary.confirmedInvitations > 1 ? "s" : ""}
                  </span>
                  <span className="px-3 py-1.5 rounded-full font-sans text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                    {invitedSummary.pendingInvitations} en attente
                  </span>
                  <span className="px-3 py-1.5 rounded-full font-sans text-xs font-semibold bg-red-50 text-error border border-red-200">
                    {invitedSummary.declinedInvitations} absente{invitedSummary.declinedInvitations > 1 ? "s" : ""}
                  </span>
                </div>
              </div>

              {invitedError && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-sans text-xs font-medium">
                  {invitedError}
                </div>
              )}

              {/* Search + Table selector */}
              <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between pt-2 border-t border-outline-variant/30">
                <div className="relative flex-1 max-w-md">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-outline pointer-events-none">
                    <IconSearch />
                  </span>
                  <input
                    type="text"
                    value={rosterSearch}
                    onChange={(e) => setRosterSearch(e.target.value)}
                    placeholder="Rechercher un invité ou une table..."
                    className="w-full rounded-xl border border-outline-variant/70 bg-white/90 pl-10 pr-9 py-2.5 font-sans text-sm text-on-surface placeholder:text-outline focus:border-plum focus:outline-none"
                  />
                  {rosterSearch && (
                    <button
                      type="button"
                      onClick={() => setRosterSearch("")}
                      aria-label="Effacer la recherche"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-plum text-xs font-bold cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="roster-table-filter"
                    className="font-sans text-xs font-semibold text-on-surface-variant whitespace-nowrap"
                  >
                    Table :
                  </label>
                  <select
                    id="roster-table-filter"
                    value={selectedTableFilter}
                    onChange={(e) => setSelectedTableFilter(e.target.value)}
                    className="rounded-xl border border-outline-variant/70 bg-white/90 px-3.5 py-2.5 font-sans text-sm text-on-surface focus:border-plum focus:outline-none min-w-[190px]"
                  >
                    <option value="all">Toutes les tables</option>
                    {rosterTableOptions.map((tableName) => (
                      <option key={tableName} value={tableName}>
                        {tableName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Status filter pills */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: "all", label: "Tous", count: rosterFilterCounts.all },
                    { key: "pending", label: "En attente", count: rosterFilterCounts.pending },
                    { key: "confirmed", label: "Confirmés", count: rosterFilterCounts.confirmed },
                    { key: "declined", label: "Absents", count: rosterFilterCounts.declined },
                  ] as const
                ).map((pill) => {
                  const isActive = rosterFilter === pill.key;
                  return (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => setRosterFilter(pill.key)}
                      className={`px-3.5 py-1.5 rounded-full font-sans text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 border ${
                        isActive
                          ? "bg-plum text-white border-plum shadow-petal-shadow"
                          : "bg-white/75 text-on-surface-variant border-outline-variant/60 hover:border-rose hover:text-plum"
                      }`}
                    >
                      <span>{pill.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                          isActive ? "bg-white/20 text-white" : "bg-surface-container text-plum"
                        }`}
                      >
                        {pill.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {invitedGuests.length === 0 && tableSummaries.length === 0 ? (
              <div className="glass rounded-2xl p-10 text-center border border-white/75">
                <p className="font-display text-lg text-plum font-semibold mb-1">
                  Aucune table ni invitation pré-chargée
                </p>
                <p className="font-sans text-xs text-on-surface-variant">
                  La liste officielle des invités et la répartition des tables apparaîtront ici dès qu&apos;elles seront disponibles.
                </p>
              </div>
            ) : filteredTableGroups.length === 0 ? (
              <div className="glass rounded-2xl p-10 text-center border border-white/75">
                <p className="font-display text-lg text-plum font-semibold mb-1">
                  Aucun résultat trouvé
                </p>
                <p className="font-sans text-xs text-on-surface-variant">
                  Modifiez votre recherche, le statut ou la table sélectionnée.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredTableGroups.map(({ summary, guests: tableGuests }) => {
                  const confirmedPct =
                    summary.totalSeats > 0
                      ? Math.min(100, Math.round((summary.confirmedSeats / summary.totalSeats) * 100))
                      : 0;
                  const declinedPct =
                    summary.totalSeats > 0
                      ? Math.min(
                          100 - confirmedPct,
                          Math.round((summary.declinedSeats / summary.totalSeats) * 100)
                        )
                      : 0;

                  return (
                    <article
                      key={summary.tableName}
                      className="glass rounded-2xl p-5 border border-white/75 flex flex-col gap-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-sans text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">
                            Table
                          </p>
                          <h3 className="font-display text-xl font-bold text-plum leading-tight break-words">
                            {summary.tableName}
                          </h3>
                        </div>
                        <span className="shrink-0 px-2.5 py-1 rounded-full font-sans text-xs font-semibold bg-[#92A87E]/15 text-[#4b613b] border border-[#92A87E]/35 whitespace-nowrap">
                          {summary.confirmedSeats}/{summary.totalSeats} confirmées
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <div className="h-1.5 w-full rounded-full bg-outline-variant/25 overflow-hidden flex">
                          {confirmedPct > 0 && (
                            <div
                              className="h-full bg-[#738A5F] transition-all"
                              style={{ width: `${confirmedPct}%` }}
                            />
                          )}
                          {declinedPct > 0 && (
                            <div
                              className="h-full bg-red-300 transition-all"
                              style={{ width: `${declinedPct}%` }}
                            />
                          )}
                        </div>
                        <p className="font-sans text-[11px] text-on-surface-variant">
                          {summary.totalInvitations} invitation{summary.totalInvitations > 1 ? "s" : ""} ·{" "}
                          {summary.pendingSeats} pl. en attente
                          {summary.declinedSeats > 0
                            ? ` · ${summary.declinedSeats} pl. absente${summary.declinedSeats > 1 ? "s" : ""}`
                            : ""}
                        </p>
                      </div>

                      {tableGuests.length === 0 ? (
                        <p className="font-sans text-xs italic text-on-surface-variant pt-2 border-t border-outline-variant/25">
                          Aucun invité affiché pour cette table.
                        </p>
                      ) : (
                        <ul className="divide-y divide-outline-variant/25 border-t border-outline-variant/25">
                          {tableGuests.map((guest) => (
                            <li
                              key={guest._id}
                              className="py-2.5 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="font-sans text-sm font-semibold text-on-surface leading-snug break-words">
                                  {guest.fullName}
                                </p>
                                <p className="font-sans text-[11px] text-on-surface-variant mt-0.5">
                                  {guest.invitationType === "couple"
                                    ? `Couple · ${guest.maxSeats} pl.`
                                    : `Seul · ${guest.maxSeats} pl.`}
                                </p>
                              </div>
                              {guest.rsvpStatus === "confirmed" ? (
                                <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#92A87E]/15 text-[#4b613b] border border-[#92A87E]/35 whitespace-nowrap">
                                  Confirmé
                                </span>
                              ) : guest.rsvpStatus === "declined" ? (
                                <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-red-50 text-error border border-red-200 whitespace-nowrap">
                                  Absent
                                </span>
                              ) : (
                                <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                                  En attente
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : activeTab === "scanner" ? (
          /* ── TAB 3: SCANNER / TESTER QR ── */
          <section>
            <QrScannerPanel onGuestUpdated={handleScannerGuestUpdated} />
          </section>
        ) : (
          /* ── TAB 4: LIVRE D'OR ── */
          <section className="space-y-4">
            <div className="glass rounded-2xl p-5 border border-white/75 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">
                  Modération des messages
                </p>
                <h2 className="font-display text-2xl font-bold text-plum">
                  Livre d&apos;Or ({guestbookEntries.length})
                </h2>
              </div>

              {guestbookEntries.length > 0 && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <label
                    className={`px-3.5 py-2 rounded-full font-sans text-xs font-semibold border transition-colors inline-flex items-center gap-2 select-none ${
                      bulkDeletingEntries || allEntryIds.length === 0
                        ? "opacity-50 cursor-not-allowed bg-white/75 border-outline-variant/60 text-on-surface-variant"
                        : allEntriesSelected
                          ? "bg-plum/10 border-plum/50 text-plum cursor-pointer"
                          : "bg-white/85 border-outline-variant/80 text-on-surface hover:border-plum hover:text-plum cursor-pointer"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={allEntriesSelected}
                      disabled={bulkDeletingEntries || allEntryIds.length === 0}
                      onChange={handleToggleSelectAllEntries}
                      className="h-4 w-4 rounded border-outline-variant text-plum accent-[#86437E] cursor-pointer disabled:cursor-not-allowed"
                    />
                    <span>
                      {allEntriesSelected ? "Tout désélectionner" : "Tout sélectionner"}
                      {selectedCount > 0 && ` (${selectedCount}/${allEntryIds.length})`}
                    </span>
                  </label>

                  {selectedCount > 0 && (
                    <button
                      type="button"
                      disabled={bulkDeletingEntries}
                      onClick={() => void handleBulkDeleteSelectedEntries()}
                      className="px-3.5 py-2 rounded-full font-sans text-xs font-semibold text-white bg-error hover:bg-error/90 shadow-petal-shadow transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {bulkDeletingEntries ? <IconSpinner size={13} /> : <IconTrash />}
                      <span>Supprimer la sélection ({selectedCount})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={bulkDeletingEntries}
                    onClick={() => void handleDeleteAllGuestbookEntries()}
                    className="px-3.5 py-2 rounded-full font-sans text-xs font-semibold text-error border border-red-200 bg-red-50/70 hover:bg-red-100/80 hover:border-red-300 transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {bulkDeletingEntries ? <IconSpinner size={13} /> : <IconTrash />}
                    <span>Tout supprimer</span>
                  </button>
                </div>
              )}
            </div>

            {guestbookEntries.length === 0 ? (
              <div className="glass rounded-2xl p-10 text-center border border-white/75">
                <p className="font-display text-lg text-plum font-semibold mb-1">
                  Aucun message pour le moment
                </p>
                <p className="font-sans text-xs text-on-surface-variant">
                  Les vœux laissés par vos invités apparaîtront ici.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {guestbookEntries.map((entry) => {
                  const id = getEntryId(entry);
                  const isDeleting = Boolean(deletingEntryIds[id]);
                  const isSelected = Boolean(id) && selectedEntryIdSet.has(id);
                  return (
                    <article
                      key={id || `${entry.authorName}-${entry.createdAt}`}
                      className={`glass rounded-2xl p-5 border flex flex-col justify-between gap-4 transition-all ${
                        isSelected
                          ? "border-plum/60 ring-1 ring-plum/20 bg-rose/5"
                          : "border-white/75"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="pt-1 flex-shrink-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={!id || bulkDeletingEntries || isDeleting}
                            onChange={() => handleToggleEntrySelection(id)}
                            aria-label={`Sélectionner le message de ${entry.authorName}`}
                            className="h-4 w-4 rounded border-outline-variant text-plum accent-[#86437E] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          />
                        </div>
                        <div
                          className="w-10 h-10 rounded-full flex-shrink-0 flex items-center justify-center font-display font-bold text-white"
                          style={{ background: "linear-gradient(135deg, #DB779B, #86437E)" }}
                        >
                          {entry.authorName.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                            <h3 className="font-sans font-semibold text-sm text-plum">
                              {entry.authorName}
                            </h3>
                            <span className="font-sans text-xs text-on-surface-variant">
                              {formatShortDate(entry.createdAt)}
                            </span>
                          </div>
                          <p className="font-display italic text-sm text-on-surface-variant leading-relaxed break-words">
                            &quot;{entry.message}&quot;
                          </p>
                        </div>
                      </div>

                      <div className="flex justify-end pt-2 border-t border-outline-variant/25">
                        <button
                          type="button"
                          disabled={isDeleting || bulkDeletingEntries || !id}
                          onClick={() => void handleDeleteGuestbookEntry(entry)}
                          className="px-3 py-1.5 rounded-full font-sans text-xs font-semibold text-error border border-red-200 bg-white/80 hover:bg-red-50 transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {isDeleting ? <IconSpinner size={13} /> : <IconTrash />}
                          Supprimer
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* ── QR Preview Modal ── */}
      {previewGuest && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-modal-title"
          onClick={() => {
            setPreviewGuest(null);
            setCopiedCode(false);
          }}
          className="fixed inset-0 z-50 bg-[#22191C]/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#FFF8F8] border border-lilac/60 shadow-glass-lg p-6 space-y-5 relative"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
                  Passe QR Invité
                </p>
                <h3 id="qr-modal-title" className="font-display text-2xl font-bold text-plum mt-0.5">
                  {previewGuest.firstName} {previewGuest.lastName}
                </h3>
                <p className="font-sans text-xs text-on-surface-variant mt-1">
                  {previewGuest.guestType === "couple"
                    ? `Couple · ${previewGuest.guestCount || 2} places`
                    : `Seul(e) · ${previewGuest.guestCount || 1} place`}
                  {" · "}
                  <span className="font-semibold text-plum">
                    {previewGuest.tableNumber ? `Table : ${previewGuest.tableNumber}` : "Table à assigner"}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPreviewGuest(null);
                  setCopiedCode(false);
                }}
                aria-label="Fermer la fenêtre"
                className="w-8 h-8 rounded-full border border-outline-variant/60 text-on-surface-variant hover:text-plum hover:border-plum flex items-center justify-center text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col items-center justify-center rounded-2xl bg-white p-5 border border-outline-variant/40">
              {previewGuest.qrCode ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewGuest.qrCode}
                    alt={`QR Code de ${previewGuest.firstName} ${previewGuest.lastName}`}
                    className="w-48 h-48 rounded-xl"
                  />
                </>
              ) : (
                <p className="font-sans text-xs text-on-surface-variant py-10">
                  Image QR non disponible pour cet invité.
                </p>
              )}

              <div className="mt-4 text-center space-y-1">
                <span className="inline-block font-mono text-xs font-bold tracking-widest px-3 py-1 rounded-full bg-plum/10 text-plum">
                  #{previewGuest.guestCode.slice(0, 8).toUpperCase()}
                </span>
                <p className="font-mono text-[11px] text-on-surface-variant break-all px-2">
                  {previewGuest.guestCode}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyCode(previewGuest.guestCode)}
                className="flex-1 py-2.5 px-4 rounded-full font-sans text-xs font-semibold text-white inline-flex items-center justify-center gap-2 shadow-petal-shadow cursor-pointer"
                style={{ background: "linear-gradient(135deg, #DB779B, #984063)" }}
              >
                <IconCopy />
                {copiedCode ? "✓ Code copié !" : "Copier le code"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewGuest(null);
                  setCopiedCode(false);
                }}
                className="py-2.5 px-5 rounded-full font-sans text-xs font-semibold border border-lilac text-plum hover:bg-rose/10 transition-colors cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Custom Confirmation Dialog ── */}
      {confirmDialog && (
        <ConfirmDialogModal
          dialog={confirmDialog}
          loading={confirmLoading}
          onCancel={() => {
            if (!confirmLoading) setConfirmDialog(null);
          }}
          onConfirm={() => void handleConfirmDialogAction()}
        />
      )}

      {/* ── Floating Toast Stack ── */}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

// ─── Subcomponents ────────────────────────────────────────────
function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: AdminToast[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-label="Notifications"
      className="fixed top-5 right-5 z-[1200] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const variantStyles =
          toast.variant === "success"
            ? "bg-[#FFF8F8]/95 border-[#92A87E]/60 text-[#3f5231]"
            : toast.variant === "error"
              ? "bg-[#FFF8F8]/95 border-error/40 text-error"
              : "bg-[#FFF8F8]/95 border-plum/35 text-plum";

        const iconBg =
          toast.variant === "success"
            ? "bg-[#92A87E]/15 text-[#4b613b]"
            : toast.variant === "error"
              ? "bg-error/10 text-error"
              : "bg-plum/10 text-plum";

        return (
          <div
            key={toast.id}
            role={toast.variant === "error" ? "alert" : "status"}
            aria-live={toast.variant === "error" ? "assertive" : "polite"}
            className={`pointer-events-auto rounded-2xl border backdrop-blur-md shadow-glass-lg px-4 py-3 flex items-start gap-3 transition-all duration-300 ${variantStyles}`}
          >
            <div
              className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center mt-0.5 ${iconBg}`}
            >
              {toast.variant === "success" ? (
                <IconCheckCircle size={17} />
              ) : toast.variant === "error" ? (
                <IconAlertCircle size={17} />
              ) : (
                <IconInfoCircle size={17} />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-sans text-xs font-bold leading-snug">
                {toast.title}
              </p>
              {toast.message && (
                <p className="font-sans text-[11px] opacity-90 mt-0.5 leading-relaxed break-words">
                  {toast.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Fermer la notification"
              className="flex-shrink-0 w-6 h-6 rounded-full hover:bg-black/5 flex items-center justify-center text-xs font-bold opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
            >
              ✕
            </button>
          </div>
        );
      })}
    </div>
  );
}

function ConfirmDialogModal({
  dialog,
  loading,
  onCancel,
  onConfirm,
}: {
  dialog: ConfirmDialogState;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const isDanger = Boolean(dialog.danger);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-description"
      onClick={onCancel}
      className="fixed inset-0 z-[1150] bg-[#22191C]/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#FFF8F8] border border-lilac/60 shadow-glass-lg p-6 space-y-5 relative"
      >
        <div className="flex items-start gap-4">
          <div
            className={`w-12 h-12 rounded-2xl flex-shrink-0 flex items-center justify-center border ${
              isDanger
                ? "bg-red-50 border-red-200 text-error"
                : "bg-plum/10 border-plum/25 text-plum"
            }`}
          >
            {isDanger ? <IconTrash size={20} /> : <IconInfoCircle size={20} />}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-sans text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">
              {isDanger ? "Action irréversible" : "Confirmation"}
            </p>
            <h3
              id="confirm-dialog-title"
              className="font-display text-xl sm:text-2xl font-bold text-plum leading-snug mt-0.5"
            >
              {dialog.title}
            </h3>
            <p
              id="confirm-dialog-description"
              className="font-sans text-sm text-on-surface-variant leading-relaxed mt-2"
            >
              {dialog.description}
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2 border-t border-outline-variant/25">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="px-5 py-2.5 rounded-full font-sans text-xs font-semibold border border-lilac text-plum hover:bg-rose/10 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`px-5 py-2.5 rounded-full font-sans text-xs font-semibold text-white shadow-petal-shadow transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
              isDanger ? "bg-error hover:bg-error/90" : ""
            }`}
            style={
              isDanger
                ? undefined
                : { background: "linear-gradient(135deg, #DB779B, #984063)" }
            }
          >
            {loading && <IconSpinner size={14} />}
            <span>{dialog.confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
function StatCard({
  label,
  value,
  subtitle,
  accent = "default",
}: {
  label: string;
  value: string;
  subtitle?: string;
  accent?: "default" | "sage" | "rose" | "plum" | "emerald";
}) {
  const valueClass =
    accent === "sage"
      ? "text-[#587046]"
      : accent === "rose"
        ? "text-primary"
        : accent === "emerald"
          ? "text-emerald-700"
          : "text-plum";

  return (
    <div className="glass rounded-2xl p-4 border border-white/80 flex flex-col justify-between">
      <p className="font-sans text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
        {label}
      </p>
      <p className={`font-display text-2xl sm:text-3xl font-bold mt-1.5 ${valueClass}`}>
        {value}
      </p>
      {subtitle && (
        <p className="font-sans text-[11px] text-on-surface-variant mt-1 leading-snug">
          {subtitle}
        </p>
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-4 py-2 rounded-full font-sans text-xs sm:text-sm font-semibold transition-all cursor-pointer inline-flex items-center gap-2 ${
        active
          ? "text-white shadow-petal-shadow"
          : "bg-white/75 text-on-surface-variant border border-outline-variant/60 hover:border-rose hover:text-plum"
      }`}
      style={active ? { background: "linear-gradient(135deg, #DB779B, #984063)" } : undefined}
    >
      <span>{label}</span>
      {typeof count === "number" && (
        <span
          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
            active ? "bg-white/25 text-white" : "bg-surface-container text-plum"
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
}
