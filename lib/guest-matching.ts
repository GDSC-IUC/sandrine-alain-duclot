const HONORIFIC_AND_NOISE_TOKENS = new Set([
  "m",
  "mr",
  "monsieur",
  "mme",
  "madame",
  "mlle",
  "mademoiselle",
  "mmme",
  "et",
  "couple",
  "famille",
  "dr",
  "pr",
  "de",
  "du",
  "la",
  "le",
]);

export interface MatchableInvitedGuest {
  _id: unknown;
  fullName: string;
  tokens: string[];
  invitationType: "single" | "couple";
  maxSeats: number;
  tableName: string;
  rsvpStatus: "pending" | "confirmed" | "declined";
  rsvpGuestId?: unknown | null;
}

export type GuestMatchResult<T extends MatchableInvitedGuest> =
  | { outcome: "matched"; invited: T }
  | { outcome: "already_responded"; invited: T }
  | { outcome: "single_as_couple_blocked"; invited: T }
  | { outcome: "ambiguous"; matches: T[] }
  | { outcome: "not_found" };

export function normalizeNameText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[&'’\-_(),./]/g, " ")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractNameTokens(input: string): string[] {
  const normalized = normalizeNameText(input);
  if (normalized.length === 0) {
    return [];
  }

  const seen = new Set<string>();
  const tokens: string[] = [];

  for (const token of normalized.split(" ")) {
    if (token.length < 2 || HONORIFIC_AND_NOISE_TOKENS.has(token)) {
      continue;
    }
    if (!seen.has(token)) {
      seen.add(token);
      tokens.push(token);
    }
  }

  return tokens;
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;

  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );

  for (let i = 0; i <= m; i += 1) {
    dp[i][0] = i;
  }
  for (let j = 0; j <= n; j += 1) {
    dp[0][j] = j;
  }

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }

  return dp[m][n];
}

function tokensEqual(a: string[], b: string[]): boolean {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size !== setB.size) {
    return false;
  }
  for (const token of setA) {
    if (!setB.has(token)) {
      return false;
    }
  }
  return true;
}

function fuzzyTokenMatch(a: string, b: string): boolean {
  return (
    a === b ||
    (Math.min(a.length, b.length) >= 5 && levenshtein(a, b) <= 1) ||
    (Math.min(a.length, b.length) >= 7 && levenshtein(a, b) <= 2)
  );
}

function strictMatch(
  inputTokens: string[],
  candTokens: string[],
  requestedType: "single" | "couple"
): boolean {
  if (inputTokens.length === 0 || candTokens.length === 0) {
    return false;
  }

  if (tokensEqual(inputTokens, candTokens)) {
    return true;
  }

  if (candTokens.length === 1) {
    return inputTokens.includes(candTokens[0]);
  }

  const minSubsetLength = requestedType === "single" ? 2 : 1;
  const isSubset =
    inputTokens.length >= minSubsetLength &&
    inputTokens.every((token) => candTokens.includes(token));
  const isSuperset = candTokens.every((token) => inputTokens.includes(token));

  return isSubset || isSuperset;
}

function fuzzyMatch(
  inputTokens: string[],
  candTokens: string[],
  requestedType: "single" | "couple"
): boolean {
  if (inputTokens.length === 0 || candTokens.length === 0) {
    return false;
  }

  const fuzzyExact =
    inputTokens.length === candTokens.length &&
    inputTokens.every((token) =>
      candTokens.some((cand) => fuzzyTokenMatch(token, cand))
    ) &&
    candTokens.every((cand) =>
      inputTokens.some((token) => fuzzyTokenMatch(token, cand))
    );

  if (fuzzyExact) {
    return true;
  }

  if (candTokens.length === 1) {
    return inputTokens.some((token) => fuzzyTokenMatch(token, candTokens[0]));
  }

  const minSubsetLength = requestedType === "single" ? 2 : 1;
  const isSubset =
    inputTokens.length >= minSubsetLength &&
    inputTokens.every((token) =>
      candTokens.some((cand) => fuzzyTokenMatch(token, cand))
    );
  const isSuperset = candTokens.every((cand) =>
    inputTokens.some((token) => fuzzyTokenMatch(token, cand))
  );

  return isSubset || isSuperset;
}

function getNormalizedCandidateTokens(rawTokens: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const token of rawTokens) {
    const clean = normalizeNameText(token);
    if (clean.length > 0 && !seen.has(clean)) {
      seen.add(clean);
      normalized.push(clean);
    }
  }

  return normalized;
}

function countTokenMatches(
  inputTokens: string[],
  candTokens: string[],
  matcher: (a: string, b: string) => boolean
): number {
  let count = 0;
  for (const cand of candTokens) {
    if (inputTokens.some((token) => matcher(token, cand))) {
      count += 1;
    }
  }
  return count;
}

function selectMaxOverlapEntries<T extends MatchableInvitedGuest>(
  matches: Array<{ item: T; tokens: string[] }>,
  inputTokens: string[],
  matcher: (a: string, b: string) => boolean
): Array<{ item: T; tokens: string[] }> {
  if (matches.length <= 1) {
    return matches;
  }

  let bestScore = -1;
  let best: Array<{ item: T; tokens: string[] }> = [];

  for (const entry of matches) {
    const score = countTokenMatches(inputTokens, entry.tokens, matcher);
    if (score > bestScore) {
      bestScore = score;
      best = [entry];
    } else if (score === bestScore) {
      best.push(entry);
    }
  }

  return best;
}

function findBestMatches<T extends MatchableInvitedGuest>(
  pool: Array<{ item: T; tokens: string[] }>,
  inputTokens: string[],
  requestedType: "single" | "couple"
): T[] {
  const strict = pool.filter((entry) =>
    strictMatch(inputTokens, entry.tokens, requestedType)
  );
  if (strict.length > 0) {
    const best = selectMaxOverlapEntries(strict, inputTokens, (a, b) => a === b);
    if (best.length > 1 && inputTokens.length >= 2) {
      const exact = best.filter((entry) => tokensEqual(inputTokens, entry.tokens));
      if (exact.length > 0) {
        return exact.map((entry) => entry.item);
      }
    }
    return best.map((entry) => entry.item);
  }

  const fuzzy = pool.filter((entry) =>
    fuzzyMatch(inputTokens, entry.tokens, requestedType)
  );
  return selectMaxOverlapEntries(fuzzy, inputTokens, fuzzyTokenMatch).map(
    (entry) => entry.item
  );
}

export function doesInputMatchCandidate(
  rawInput: string,
  candidate: MatchableInvitedGuest,
  requestedType: "single" | "couple"
): boolean {
  const inputTokens = extractNameTokens(rawInput);
  const candTokens = getNormalizedCandidateTokens(candidate.tokens);
  if (inputTokens.length === 0 || candTokens.length === 0) {
    return false;
  }
  return (
    strictMatch(inputTokens, candTokens, requestedType) ||
    fuzzyMatch(inputTokens, candTokens, requestedType)
  );
}

function resolveSingleMatch<T extends MatchableInvitedGuest>(
  invited: T
): GuestMatchResult<T> {
  if (invited.rsvpGuestId != null || invited.rsvpStatus !== "pending") {
    return { outcome: "already_responded", invited };
  }
  return { outcome: "matched", invited };
}

export function matchInvitedGuest<T extends MatchableInvitedGuest>(
  roster: T[],
  rawInput: string,
  requestedType: "single" | "couple"
): GuestMatchResult<T> {
  const inputTokens = extractNameTokens(rawInput);
  if (inputTokens.length === 0) {
    return { outcome: "not_found" };
  }

  const couplePool: Array<{ item: T; tokens: string[] }> = [];
  const singlePool: Array<{ item: T; tokens: string[] }> = [];

  for (const item of roster) {
    const entry = { item, tokens: getNormalizedCandidateTokens(item.tokens) };
    if (item.invitationType === "couple") {
      couplePool.push(entry);
    } else {
      singlePool.push(entry);
    }
  }

  if (requestedType === "couple") {
    const coupleMatches = findBestMatches(couplePool, inputTokens, requestedType);
    if (coupleMatches.length === 0) {
      const singleMatches = findBestMatches(singlePool, inputTokens, requestedType);
      if (singleMatches.length >= 1) {
        return { outcome: "single_as_couple_blocked", invited: singleMatches[0] };
      }
      return { outcome: "not_found" };
    }
    if (coupleMatches.length > 1) {
      return { outcome: "ambiguous", matches: coupleMatches };
    }
    return resolveSingleMatch(coupleMatches[0]);
  }

  const singleMatches = findBestMatches(singlePool, inputTokens, requestedType);
  if (singleMatches.length === 1) {
    return resolveSingleMatch(singleMatches[0]);
  }
  if (singleMatches.length > 1) {
    return { outcome: "ambiguous", matches: singleMatches };
  }

  const coupleMatches = findBestMatches(couplePool, inputTokens, requestedType);
  if (coupleMatches.length === 0) {
    return { outcome: "not_found" };
  }
  if (coupleMatches.length > 1) {
    return { outcome: "ambiguous", matches: coupleMatches };
  }
  return resolveSingleMatch(coupleMatches[0]);
}
