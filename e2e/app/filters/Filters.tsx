"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type SearchParams,
  useResponsiveSearchParams,
  useSetResponsiveSearchParams,
} from "../../../dist";
import { revalidate } from "./actions";

const options: Record<string, SearchParams> = {
  "from a": { from: "a" },
  "from b": { from: "b" },
  "from c": { from: "c" },
  "no from": { from: undefined },
  "tab 1": { tab: "1" },
  "tab 2": { tab: "2" },
  "tags x y": { tag: ["x", "y"] },
};

export function Filters() {
  const params = useResponsiveSearchParams();
  const setParams = useSetResponsiveSearchParams();
  const router = useRouter();

  return (
    <div>
      <p data-testid="selected">{params.from ?? "none"}</p>
      {Object.entries(options).map(([label, option]) => (
        <button
          key={label}
          onClick={() => setParams((prev) => ({ ...prev, ...option }))}
        >
          {label}
        </button>
      ))}
      <button onClick={() => router.refresh()}>refresh</button>
      <button onClick={() => revalidate()}>revalidate</button>
      <Link href="/other" prefetch={false}>
        other page
      </Link>
    </div>
  );
}
