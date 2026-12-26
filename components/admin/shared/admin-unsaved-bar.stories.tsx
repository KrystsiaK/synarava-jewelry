import type { CSSProperties } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { AdminUnsavedBar } from "./admin-unsaved-bar";

const frame: CSSProperties = {
  "--adm-panel": "#ffffff",
  "--adm-border": "rgba(66, 55, 42, 0.18)",
  "--adm-danger-ink": "#9d3836",
  background: "#f2f1ee",
  minHeight: "12rem",
  position: "relative",
} as CSSProperties;

const meta = {
  title: "synarava-cms/AdminUnsavedBar",
  component: AdminUnsavedBar,
  decorators: [
    (Story) => (
      <div className="admin-modal-root p-6" style={frame}>
        <p className="mb-24 text-sm">The bar stays at the bottom of this frame.</p>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AdminUnsavedBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Review: Story = {
  args: {
    label: "Unsaved: PT, RU",
    discardLabel: "Discard",
    saveLabel: "Save",
    onDiscard: () => {},
    onSave: () => {},
  },
};

export const List: Story = {
  args: {
    label: "2 unsaved",
    discardLabel: "Discard all",
    saveLabel: "Save all",
    saveVariant: "secondary",
    onDiscard: () => {},
    onSave: () => {},
  },
};

export const WithError: Story = {
  args: {
    label: "Unsaved: Original",
    discardLabel: "Discard",
    saveLabel: "Save",
    error: "This text was changed elsewhere. Check it and save again.",
    onDiscard: () => {},
    onSave: () => {},
  },
};
