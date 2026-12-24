export function normalizePatientId(id: unknown): string {
  return String(id ?? '').trim().toLowerCase();
}

function randomHex4(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(2);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  return Math.floor(Math.random() * 0xffff)
    .toString(16)
    .padStart(4, '0')
    .toUpperCase();
}

/**
 * Generates a collision-safe synthetic local patient ID checked against
 * existing IDs (case-insensitive, trimmed).
 */
export function generateLocalPatientId(
  existingIds: Iterable<string> = [],
  now: Date = new Date()
): string {
  const used = new Set<string>();
  for (const id of existingIds) {
    const norm = normalizePatientId(id);
    if (norm) used.add(norm);
  }
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const datePart = `${yyyy}${mm}${dd}`;

  for (let attempt = 0; attempt < 50; attempt += 1) {
    const candidate = `PT-EG-${datePart}-${randomHex4()}`;
    if (!used.has(normalizePatientId(candidate))) {
      return candidate;
    }
  }
  // Extremely unlikely fallback combining timestamp base36 + random suffix
  return `PT-EG-${datePart}-${Date.now().toString(36).toUpperCase()}-${randomHex4()}`;
}

export function hasLocalPatientIdConflict(
  existingPatients: ReadonlyArray<{ id: string }>,
  candidateId: string,
  editingOriginalId?: string
): boolean {
  const target = normalizePatientId(candidateId);
  if (!target) return false;
  const original = normalizePatientId(editingOriginalId);
  return existingPatients.some((p) => {
    const existing = normalizePatientId(p.id);
    if (!existing) return false;
    if (original && existing === original) return false;
    return existing === target;
  });
}

export function validateLocalPatientId(
  existingPatients: ReadonlyArray<{ id: string }>,
  candidateId: string,
  isNew: boolean,
  editingOriginalId?: string
): { ok: true; id: string } | { ok: false; reason: 'empty' | 'duplicate' } {
  const trimmed = String(candidateId ?? '').trim();
  if (!trimmed) {
    return { ok: false, reason: 'empty' };
  }
  if (isNew) {
    if (hasLocalPatientIdConflict(existingPatients, trimmed)) {
      return { ok: false, reason: 'duplicate' };
    }
    return { ok: true, id: trimmed };
  }
  if (hasLocalPatientIdConflict(existingPatients, trimmed, editingOriginalId)) {
    return { ok: false, reason: 'duplicate' };
  }
  return { ok: true, id: trimmed };
}
