"use client";

import { ChevronDown, ChevronUp, Trash2 } from "lucide-react";

import {
  AdminButton,
  AdminHelp,
  AdminRichTextField,
  AdminSectionCard,
  AdminTextField,
} from "@/components/synarava-cms";
import { ListOrdered } from "lucide-react";

type DocumentSection = {
  id: string;
  label: string;
  title: string;
  body: string;
  panelOpen: boolean;
};

function firstLine(value: string) {
  return value.replace(/<[^>]+>/g, " ").trim().split(/\n/)[0] ?? "";
}

export function PageDocumentSections({
  slug,
  kind,
  sections,
  maxItems,
  onChange,
  onUpdate,
  onOpenChange,
  createSection,
}: {
  slug: string;
  kind: "legal" | "service";
  sections: DocumentSection[];
  maxItems: number;
  onChange: (next: DocumentSection[]) => void;
  onUpdate: (id: string, key: "label" | "title" | "body", value: string) => void;
  onOpenChange: (index: number, open: boolean) => void;
  createSection: () => DocumentSection;
}) {
  function move(index: number, direction: -1 | 1) {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= sections.length) return;
    const next = [...sections];
    const [item] = next.splice(index, 1);
    next.splice(nextIndex, 0, item);
    onChange(next);
  }

  return (
    <AdminSectionCard
      icon={ListOrdered}
      title="Sections"
      help={
        kind === "service" ? (
          <AdminHelp>
            Add, remove, and reorder sections for /{slug}. Edit the section name and body for each language.
            Section order is shared across languages.
          </AdminHelp>
        ) : (
          <AdminHelp>
            Add, remove, and reorder sections. Edit the section name (table of contents), title, and body
            for each language. Section order is shared across languages. Saved content is managed exclusively from
            Admin — empty fields remain empty on the site. Body fields use the rich-text editor (bold, lists,
            internal and remote links). Existing Markdown still renders on the storefront until re-saved.
          </AdminHelp>
        )
      }
      actions={
        <AdminButton
          variant="secondary"
          disabled={sections.length >= maxItems}
          onClick={() => onChange([...sections, createSection()])}
        >
          Add section
        </AdminButton>
      }
    >
      <ol className="adm-page-sections">
        {sections.map((section, index) => {
          const name = section.label.trim() || section.title.trim() || `Section ${index + 1}`;
          return (
            <li key={section.id} data-open={section.panelOpen ? "true" : "false"}>
              <div className="adm-page-section__row">
                <b>{index + 1}</b>
                <button
                  type="button"
                  className="adm-page-section__copy"
                  aria-expanded={section.panelOpen}
                  onClick={() => onOpenChange(index, !section.panelOpen)}
                >
                  <strong>{name}</strong>
                  <small>{firstLine(section.body) || firstLine(section.title)}</small>
                </button>
                <div className="adm-page-section__actions">
                  <button type="button" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => move(index, -1)}>
                    <ChevronUp size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${name} down`}
                    disabled={index === sections.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ChevronDown size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${name}`}
                    onClick={() => onChange(sections.filter((item) => item.id !== section.id))}
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div
                className="adm-page-section__panel adm-pe-fields"
                data-open={section.panelOpen ? "true" : "false"}
                aria-hidden={section.panelOpen ? undefined : true}
              >
                <AdminTextField
                  label={kind === "legal" ? "Section name" : "Section name"}
                  help={kind === "legal" ? <AdminHelp>Shown in the table of contents and as the section eyebrow on the page.</AdminHelp> : undefined}
                  value={section.label}
                  onChange={(event) => onUpdate(section.id, "label", event.target.value)}
                />
                <AdminTextField
                  label="Title"
                  value={section.title}
                  onChange={(event) => onUpdate(section.id, "title", event.target.value)}
                />
                <AdminRichTextField
                  label="Body"
                  value={section.body}
                  onChange={(value) => onUpdate(section.id, "body", value)}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </AdminSectionCard>
  );
}
