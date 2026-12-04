export function triggerHaptic(pattern: number | number[] = 14): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  } catch {
    return;
  }
}
