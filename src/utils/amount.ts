const MAX_AMOUNT = 9_999_999.99;

/**
 * Parses user input like "250", "250.5", "RM 1,250.00" into a number of ringgit.
 * Returns null when empty OR invalid; use isValidAmountInput to tell them apart.
 */
export function parseAmount(input: string): number | null {
  const cleaned = input.replace(/rm/gi, '').replace(/[,\s]/g, '');
  if (cleaned === '') {
    return null;
  }
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const value = Number(cleaned);
  return value <= MAX_AMOUNT ? Math.round(value * 100) / 100 : null;
}

/** Empty is valid (amount is optional); otherwise it must parse. */
export function isValidAmountInput(input: string): boolean {
  return input.trim() === '' || parseAmount(input) !== null;
}
