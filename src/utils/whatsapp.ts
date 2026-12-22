/**
 * Normalize Egyptian or international phone numbers for WhatsApp deep links (wa.me).
 * Strips formatting characters, converts local Egyptian `01xxxxxxxxx` numbers to `201xxxxxxxxx`,
 * and removes leading `+` or `00`.
 */
export function normalizeWhatsAppPhone(raw: string): string {
  const digits = String(raw ?? '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('20') && digits.length >= 12) return digits;
  if (digits.startsWith('01') && digits.length === 11) return `20${digits.slice(1)}`;
  if (digits.startsWith('0') && digits.length >= 10) return `20${digits.slice(1)}`;
  return digits;
}

export function buildWhatsAppUrl(phone: string, message?: string): string {
  const normalized = normalizeWhatsAppPhone(phone);
  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  return normalized ? `https://wa.me/${normalized}${query}` : `https://wa.me/${query}`;
}
