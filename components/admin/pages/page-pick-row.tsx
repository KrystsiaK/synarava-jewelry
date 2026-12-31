"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";

import { sizedImage } from "@/components/admin/products/product-helpers";
import { AdminSelectField } from "@/components/synarava-cms";

type PickOption = {
  id: string;
  title: string;
  slug: string;
  image?: string | null;
  category?: string;
};

export function PagePickRow({
  label,
  name,
  value,
  onChange,
  options,
  emptyLabel,
  disabledIds,
  photo,
  title,
  meta,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onRemove,
}: {
  label: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options: PickOption[];
  emptyLabel: string;
  disabledIds: string[];
  photo?: string | null;
  title: string;
  meta: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
}) {
  const [changing, setChanging] = useState(false);
  const selectHost = useRef<HTMLDivElement>(null);
  const showSelect = !value || changing;

  useEffect(() => {
    if (!changing) return;
    selectHost.current?.querySelector("select")?.focus();
  }, [changing]);

  // React resets the form after a successful action. A remounted select can be
  // cleared by that reset while its controlled value stays the same, so put the
  // saved slot back after the reset event.
  useEffect(() => {
    const form = selectHost.current?.closest("form");
    if (!form) return;
    const restore = () => {
      queueMicrotask(() => {
        const select = selectHost.current?.querySelector("select");
        if (select && select.value !== value) select.value = value;
      });
    };
    form.addEventListener("reset", restore);
    return () => form.removeEventListener("reset", restore);
  }, [value]);

  return (
    <div className="adm-page-pick-slot">
      {value ? (
        <div className="adm-page-pick">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={sizedImage(photo, 96)} alt="" />
          ) : (
            <span className="adm-page-pick__tile" aria-hidden="true" />
          )}
          <span className="adm-page-pick__copy">
            <strong>{title}</strong>
            <small>{meta}</small>
          </span>
          <div className="adm-page-pick__actions">
            <button type="button" className="adm-page-pick__change" onClick={() => setChanging(true)}>
              Change
            </button>
            <button type="button" aria-label={`Move ${label} up`} disabled={!canMoveUp} onClick={onMoveUp}>
              <ChevronUp size={18} aria-hidden="true" />
            </button>
            <button type="button" aria-label={`Move ${label} down`} disabled={!canMoveDown} onClick={onMoveDown}>
              <ChevronDown size={18} aria-hidden="true" />
            </button>
            <button type="button" aria-label={`Remove ${label}`} onClick={onRemove}>
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
      <div
        ref={selectHost}
        className="adm-page-pick__select"
        data-open={showSelect ? "true" : "false"}
        aria-hidden={showSelect ? undefined : true}
      >
        <AdminSelectField
          label={label}
          name={name}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            setChanging(false);
          }}
        >
          <option value="">{emptyLabel}</option>
          {options.map((option) => (
            <option
              key={option.id}
              value={option.id}
              disabled={option.id !== value && disabledIds.includes(option.id)}
            >
              {option.title} · /{option.slug}
            </option>
          ))}
        </AdminSelectField>
      </div>
    </div>
  );
}

export function PagePickList({ children }: { children: ReactNode }) {
  return <ul className="adm-page-picks">{children}</ul>;
}
