"use client";

import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { normalizeArabic } from "@/frontend/arabic-search";

export type ClientComboboxOption = {
  id: string;
  name: string;
  company?: string | null;
  phone?: string | null;
};

function formatClientLabel(c: ClientComboboxOption): string {
  const company = c.company?.trim();
  return company ? `${c.name} (${company})` : c.name;
}

function matchesQuery(c: ClientComboboxOption, q: string): boolean {
  if (!q) return true;
  const nq = normalizeArabic(q);
  return (
    normalizeArabic(c.name ?? "").includes(nq) || normalizeArabic(c.company ?? "").includes(nq)
  );
}

type Props = {
  id?: string;
  label?: string;
  clients: ClientComboboxOption[];
  value: string;
  onChange: (clientId: string) => void;
  generalClientId?: string;
  generalClientLabel?: string;
  /** Fixed top options (e.g. both internal companies) — always shown regardless of currency. */
  presetOptions?: Array<{ id: string; label: string }>;
  addClientLabel?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  onAddClient?: () => void;
};

export function ClientSearchCombobox({
  id,
  label = "العميل",
  clients,
  value,
  onChange,
  generalClientId,
  generalClientLabel = "عميل عام",
  presetOptions,
  addClientLabel = "+ إضافة عميل",
  placeholder = "ابحث بالاسم أو الشركة…",
  required,
  disabled,
  className,
  onAddClient,
}: Props) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = useMemo(() => clients.find((c) => c.id === value), [clients, value]);

  const hiddenClientIds = useMemo(() => {
    const ids = new Set<string>();
    if (generalClientId) ids.add(generalClientId);
    for (const p of presetOptions ?? []) ids.add(p.id);
    return ids;
  }, [generalClientId, presetOptions]);

  const closedLabel = useMemo(() => {
    const preset = presetOptions?.find((p) => p.id === value);
    if (preset) return preset.label;
    if (generalClientId && value === generalClientId) return generalClientLabel;
    if (selected) return formatClientLabel(selected);
    return "";
  }, [selected, value, generalClientId, generalClientLabel, presetOptions]);

  const filteredClients = useMemo(() => {
    const q = query.trim();
    return clients.filter((c) => {
      if (hiddenClientIds.has(c.id)) return false;
      return matchesQuery(c, q);
    });
  }, [clients, query, hiddenClientIds]);

  const filteredPresets = useMemo(() => {
    const q = query.trim();
    return (presetOptions ?? []).filter((p) =>
      matchesQuery({ id: p.id, name: p.label, company: "" }, q),
    );
  }, [presetOptions, query]);

  const showGeneral =
    Boolean(generalClientId) &&
    !presetOptions?.some((p) => p.id === generalClientId) &&
    matchesQuery({ id: generalClientId!, name: generalClientLabel, company: "" }, query.trim());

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
  const showEmpty =
    filteredPresets.length === 0 && !showGeneral && filteredClients.length === 0 && !onAddClient;

  return (
    <div ref={rootRef} className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-gray-700">
        {label}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          autoComplete="off"
          disabled={disabled}
          value={inputValue}
          placeholder={placeholder}
          required={required && !value}
          className="w-full rounded-lg border border-gray-300 bg-white py-2.5 pl-10 pr-3 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30 disabled:cursor-not-allowed disabled:bg-gray-50"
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
          className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
        {required ? <input type="hidden" name={id ? `${id}-value` : undefined} value={value} required /> : null}

        {open && !disabled ? (
          <ul
            id={listboxId}
            role="listbox"
            className="absolute z-[200] mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg ring-1 ring-black/5"
          >
            {filteredPresets.map((p) => (
              <li key={p.id} role="option" aria-selected={value === p.id}>
                <button
                  type="button"
                  className={`flex w-full px-3 py-2.5 text-start text-sm transition-colors hover:bg-gray-50 ${
                    value === p.id ? "bg-brand-light/10 font-semibold text-brand-dark" : "text-gray-800"
                  }`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(p.id)}
                >
                  {p.label}
                </button>
              </li>
            ))}

            {showGeneral && generalClientId ? (
              <li role="option" aria-selected={value === generalClientId}>
                <button
                  type="button"
                  className={`flex w-full px-3 py-2.5 text-start text-sm transition-colors hover:bg-gray-50 ${
                    value === generalClientId ? "bg-brand-light/10 font-semibold text-brand-dark" : "text-gray-800"
                  }`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(generalClientId)}
                >
                  {generalClientLabel}
                </button>
              </li>
            ) : null}

            {onAddClient ? (
              <li className="border-b border-gray-100">
                <button
                  type="button"
                  className="flex w-full px-3 py-2.5 text-start text-sm font-semibold text-brand-dark hover:bg-brand-light/10"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    close();
                    onAddClient();
                  }}
                >
                  {addClientLabel}
                </button>
              </li>
            ) : null}

            {filteredClients.map((c) => (
              <li key={c.id} role="option" aria-selected={value === c.id}>
                <button
                  type="button"
                  className={`flex w-full flex-col px-3 py-2.5 text-start text-sm transition-colors hover:bg-gray-50 ${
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
              <li className="px-3 py-3 text-center text-sm text-gray-500">لا توجد نتائج</li>
            ) : null}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
