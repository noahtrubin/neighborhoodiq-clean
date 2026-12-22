"use client";

import { COMPARE_MAX, toggleCompare, useCompare } from "./lib/useCompare";
import Icon from "./components/Icon";

export default function CompareButton({ zip }: { zip: string }) {
  const list = useCompare();
  const on = list.includes(zip);
  const full = !on && list.length >= COMPARE_MAX;

  return (
    <button
      type="button"
      className="niq-tab"
      data-active={on}
      disabled={full}
      aria-pressed={on}
      onClick={() => toggleCompare(zip)}
      title={
        on
          ? "Remove from compare"
          : full
            ? `Compare holds ${COMPARE_MAX} ZIPs. Remove one first.`
            : "Add to compare"
      }
    >
      <Icon name={on ? "check" : "compare"} size={15} />
      {on ? "Comparing" : full ? "Compare full" : "Compare"}
    </button>
  );
}
