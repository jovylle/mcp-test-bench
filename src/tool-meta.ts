export interface Annotations {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
}

export interface Badge {
  label: string;
  tone: "safe" | "danger" | "neutral";
}

export function badgesFor(a: Annotations | undefined): Badge[] {
  const out: Badge[] = [];
  if (a?.readOnlyHint === true) out.push({ label: "read-only", tone: "safe" });
  if (a?.destructiveHint === true) out.push({ label: "destructive", tone: "danger" });
  if (a?.idempotentHint === true) out.push({ label: "idempotent", tone: "neutral" });
  if (a?.openWorldHint === true) out.push({ label: "open-world", tone: "neutral" });
  return out;
}

/** Anything not explicitly marked readOnlyHint: true needs a confirmation before it is called. */
export function needsConfirmation(a: Annotations | undefined): boolean {
  return a?.readOnlyHint !== true;
}
