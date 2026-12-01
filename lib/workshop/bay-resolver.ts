import type { LaborService, ServiceBay } from '../types/service.ts';
import { MOCK_SERVICES } from '../mock-data/services.ts';
import { MOCK_SERVICE_BAYS } from './workshop-mock-data.ts';

export interface BayOption {
  id: string;
  name: string;
}

export interface LaborServiceBayLookup {
  code?: string | null;
  name?: string | null;
  bay?: string | null;
}

export interface ResolvedBay {
  bayId: string | null;
  bayName: string;
}

function normalizeBayText(value: string): string {
  return value
    .toLowerCase()
    .replaceAll(/[()/_-]+/g, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim();
}

function extractBayNumber(value: string): string | null {
  const match = /\bbay\s*(\d+)\b/i.exec(value);
  return match ? match[1] : null;
}

function stripLaborPrefix(value: string): string {
  return value.replace(/^labor\s*:\s*/i, '').trim();
}

/**
 * Matches a bay label/hint (e.g. "Bay 3 / Mechanical Bay", "Bay 3", "Mechanical Bay")
 * against canonical workshop service bays (e.g. "Bay 3 (Mechanical Bay)").
 */
export function matchServiceBay(
  bayHint: string | null | undefined,
  serviceBays: ReadonlyArray<BayOption | ServiceBay>
): BayOption | null {
  if (!bayHint || serviceBays.length === 0) {
    return null;
  }

  const trimmed = bayHint.trim();
  if (!trimmed || trimmed.toLowerCase() === 'unassigned bay' || trimmed.toLowerCase() === 'unassigned') {
    return null;
  }

  const validBays = serviceBays.filter(
    (b): b is BayOption | ServiceBay => Boolean(b && typeof b.name === 'string' && b.name.trim().length > 0)
  );
  if (validBays.length === 0) {
    return null;
  }

  const lower = trimmed.toLowerCase();

  // 1. Exact case-insensitive match
  const exact = validBays.find((b) => b.name.trim().toLowerCase() === lower);
  if (exact) {
    return { id: exact.id, name: exact.name };
  }

  // 2. Punctuation/separator-normalized match ("Bay 3 / Mechanical Bay" === "Bay 3 (Mechanical Bay)")
  const normalizedHint = normalizeBayText(trimmed);
  const normalizedExact = validBays.find((b) => normalizeBayText(b.name) === normalizedHint);
  if (normalizedExact) {
    return { id: normalizedExact.id, name: normalizedExact.name };
  }

  // 3. Direct substring match on normalized strings (e.g. "Bay 4 / Heavy Repair" in "Bay 4 (Heavy Repair & Tuning)")
  const normalizedSubstring = validBays.find((b) => {
    const normBay = normalizeBayText(b.name);
    return normBay.includes(normalizedHint) || normalizedHint.includes(normBay);
  });
  if (normalizedSubstring) {
    return { id: normalizedSubstring.id, name: normalizedSubstring.name };
  }

  // 4. Bay number match (e.g. "Bay 2" or "Bay 2 / Scooter Bay" -> "Bay 2 (Scooter Bay)")
  const hintBayNumber = extractBayNumber(trimmed);
  if (hintBayNumber) {
    const numberMatch = validBays.find((b) => extractBayNumber(b.name) === hintBayNumber);
    if (numberMatch) {
      return { id: numberMatch.id, name: numberMatch.name };
    }
  }

  // 5. Descriptive segment match after "/" or "-" (e.g. "Mechanical Bay", "Quick Bay", "Heavy Repair")
  const segments = trimmed
    .split(/[/()-]+/)
    .map((s) => normalizeBayText(s))
    .filter((s) => s.length >= 4 && !/^bay\s*\d+$/.test(s));

  for (const segment of segments) {
    const segMatch = validBays.find((b) => normalizeBayText(b.name).includes(segment));
    if (segMatch) {
      return { id: segMatch.id, name: segMatch.name };
    }
  }

  return null;
}

/**
 * Resolves the configured bay string from a labor service catalog based on service code or name.
 */
export function resolveBayHintFromService(
  serviceCode?: string | null,
  serviceName?: string | null,
  explicitBay?: string | null,
  laborServices: ReadonlyArray<LaborServiceBayLookup | LaborService> = MOCK_SERVICES
): string | null {
  const cleanedExplicit = explicitBay?.trim();
  if (
    cleanedExplicit &&
    cleanedExplicit.toLowerCase() !== 'unassigned bay' &&
    cleanedExplicit.toLowerCase() !== 'unassigned'
  ) {
    return cleanedExplicit;
  }

  const catalog: ReadonlyArray<LaborServiceBayLookup> =
    laborServices.length > 0 ? [...laborServices, ...MOCK_SERVICES] : MOCK_SERVICES;

  const cleanCode = serviceCode?.trim().toLowerCase();
  if (cleanCode) {
    const codeMatch = catalog.find((s) => s.code?.trim().toLowerCase() === cleanCode && s.bay?.trim());
    if (codeMatch?.bay) {
      return codeMatch.bay.trim();
    }
  }

  const cleanName = serviceName ? stripLaborPrefix(serviceName).toLowerCase() : '';
  if (cleanName) {
    const exactNameMatch = catalog.find(
      (s) => s.name && stripLaborPrefix(s.name).toLowerCase() === cleanName && s.bay?.trim()
    );
    if (exactNameMatch?.bay) {
      return exactNameMatch.bay.trim();
    }

    const partialNameMatch = catalog.find((s) => {
      if (!s.name || !s.bay?.trim()) return false;
      const candidate = stripLaborPrefix(s.name).toLowerCase();
      return candidate.includes(cleanName) || cleanName.includes(candidate);
    });
    if (partialNameMatch?.bay) {
      return partialNameMatch.bay.trim();
    }
  }

  return null;
}

/**
 * Pure end-to-end resolver: determines the canonical service bay (bayId + bayName)
 * for an availed customer service using explicit bay hint, service catalog, and available bays.
 */
export function resolveCanonicalServiceBay(params: {
  explicitBay?: string | null;
  serviceCode?: string | null;
  serviceName?: string | null;
  serviceBays?: ReadonlyArray<BayOption | ServiceBay>;
  laborServices?: ReadonlyArray<LaborServiceBayLookup | LaborService>;
}): ResolvedBay {
  const bayHint = resolveBayHintFromService(
    params.serviceCode,
    params.serviceName,
    params.explicitBay,
    params.laborServices ?? MOCK_SERVICES
  );

  if (!bayHint) {
    return { bayId: null, bayName: 'Unassigned Bay' };
  }

  const bays = params.serviceBays && params.serviceBays.length > 0 ? params.serviceBays : MOCK_SERVICE_BAYS;
  const matched = matchServiceBay(bayHint, bays);
  if (matched) {
    return { bayId: matched.id, bayName: matched.name };
  }

  return { bayId: null, bayName: bayHint };
}
