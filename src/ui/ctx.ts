import type { Session } from "../client";

/** What the cards need to know about the live connection. */
export interface Ctx {
  session(): Session;
  url(): string;
  usesToken(): boolean;
}
