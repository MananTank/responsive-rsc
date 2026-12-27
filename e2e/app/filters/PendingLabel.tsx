"use client";

import { isRSCPending } from "../../../dist";

export function PendingLabel() {
  return <p data-testid="kept-pending">{isRSCPending() ? "yes" : "no"}</p>;
}
