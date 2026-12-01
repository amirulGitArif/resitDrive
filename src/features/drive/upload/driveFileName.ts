/**
 * Drive file names for receipts.
 *   With merchant AND amount:  2026-11-26_Medical_KPJ-Healthcare_250.00.jpg
 *   Otherwise:                 2026-11-26_Medical_Receipt_001.jpg
 * Names are unique across this app's receipts (a numeric suffix is added on collision).
 */
export interface NameInput {
  receiptDate: string; // YYYY-MM-DD
  categoryLabel: string; // e.g. "Medical", "Sports"
  merchantName: string | null;
  amount: number | null;
}

const MAX_MERCHANT_LENGTH = 30;

/** Keeps letters/digits/basic punctuation; removes characters Drive/OS file names dislike. */
export function sanitizePart(value: string, maxLength: number): string {
  return value
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-._]+|[-._]+$/g, '')
    .slice(0, maxLength)
    .replace(/[-._]+$/g, '');
}

const pad3 = (n: number) => String(n).padStart(3, '0');

function withAmount(input: NameInput, merchant: string, suffix: number): string {
  const amount = (input.amount as number).toFixed(2);
  const tail = suffix > 1 ? `_${suffix}` : '';
  return `${input.receiptDate}_${sanitizePart(input.categoryLabel, 30)}_${merchant}_${amount}${tail}.jpg`;
}

function fallback(input: NameInput, sequence: number): string {
  return `${input.receiptDate}_${sanitizePart(input.categoryLabel, 30)}_Receipt_${pad3(sequence)}.jpg`;
}

/** First name for this receipt that `isTaken` says is free. */
export async function pickUniqueFileName(
  input: NameInput,
  isTaken: (name: string) => Promise<boolean>,
): Promise<string> {
  const merchant = input.merchantName ? sanitizePart(input.merchantName, MAX_MERCHANT_LENGTH) : '';
  const hasBoth = merchant !== '' && input.amount != null && Number.isFinite(input.amount);

  for (let n = 1; n < 1000; n++) {
    const candidate = hasBoth ? withAmount(input, merchant, n) : fallback(input, n);
    if (!(await isTaken(candidate))) {
      return candidate;
    }
  }
  // Practically unreachable; keep names unique anyway.
  return `${input.receiptDate}_${Date.now()}.jpg`;
}
