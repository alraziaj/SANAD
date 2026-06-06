"use client";

import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { normalizeArabic } from "@/frontend/arabic-search";

export type ClientFilterOption = {
  id: string;
  name: string;
  company?: string | null;
};

function matchesQuery(c: ClientFilterOption, q: string): boolean {
  if (!q) return true;
  const nq = normalizeArabic(q);
  return (
    normalizeArabic(c.name ?? "").includes(nq) || normalizeArabic(c.company ?? "").includes(nq)
  );
}

type Props = {
  clients: ClientFilterOption[];
  value: string;
  onChange: (clientId: string) => void;
  emptyLabel?: string;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
};

export function ClientFilterCombobox({
  clients,
  value,
  onChange,
  emptyLabel = "العملاء: الكل",
  placeholder = "ابحث بالاسم…",
  className = "",
  disabled,
}: Props) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = useMemo(() => clients.find((c) => c.id === value), [clients, value]);

  const closedLabel = useMemo(() => {
    if (!value) return emptyLabel;
    if (selected) {
      const company = selected.company?.trim();
      return company ? `${selected.name} (${company})` : selected.name;
    }
    return emptyLabel;
  }, [selected, value, emptyLabel]);

  const filteredClients = useMemo(() => {
    const q = query.trim();
    return clients.filter((c) => matchesQuery(c, q));
  }, [clients, query]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
  }, []);

  const pick = useCallback(
    (clientId: string) => {
      onChange(clientId);
      close();
      inputRef.current?.blur();
    },
    [onChange, close],
  );

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  const inputValue = open ? query : closedLabel;
  const showEmpty = filteredClients.length === 0;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-autocomplete="list"
        autoComplete="off"
        disabled={disabled}
        value={inputValue}
        placeholder={open ? placeholder : undefined}
        className="h-10 w-full rounded-xl border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 disabled:cursor-not-allowed disabled:opacity-70 sm:h-9 sm:min-w-[160px]"
        onFocus={() => {
          if (disabled) return;
          setOpen(true);
          setQuery("");
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
      />
      <ChevronDown
        className={`pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`}
        aria-hidden
      />

      {open && !disabled ? (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-[200] mt-1 max-h-60 w-full min-w-[200px] overflow-y-auto rounded-xl border border-gray-200 bg-white py-1 shadow-lg ring-1 ring-black/5"
        >
          <li role="option" aria-selected={!value}>
            <button
              type="button"
              className={`flex w-full px-3 py-2 text-start text-sm transition-colors hover:bg-gray-50 ${
                !value ? "bg-brand-light/10 font-semibold text-brand-dark" : "text-gray-800"
              }`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick("")}
            >
              {emptyLabel}
            </button>
          </li>

          {filteredClients.map((c) => (
            <li key={c.id} role="option" aria-selected={value === c.id}>
              <button
                type="button"
                className={`flex w-full flex-col px-3 py-2 text-start text-sm transition-colors hover:bg-gray-50 ${
                  value === c.id ? "bg-brand-light/10 font-semibold text-brand-dark" : "text-gray-800"
                }`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(c.id)}
              >
                <span>{c.name}</span>
                {c.company?.trim() ? (
                  <span className="mt-0.5 text-xs text-gray-500">{c.company}</span>
                ) : null}
              </button>
            </li>
          ))}

          {showEmpty ? (
            <li className="px-3 py-2.5 text-center text-sm text-gray-500">لا توجد نتائج</li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
