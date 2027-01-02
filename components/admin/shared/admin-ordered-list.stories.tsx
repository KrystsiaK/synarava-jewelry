import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { AdminOrderedList, AdminTextField } from "@/components/synarava-cms";

const meta = {
  title: "synarava-cms/AdminOrderedList",
  component: AdminOrderedList,
  decorators: [
    (Story) => (
      <div className="admin-modal-root min-h-screen bg-[var(--adm-bg)] p-6 text-[var(--adm-ink)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AdminOrderedList>;

export default meta;
type Story = StoryObj<typeof meta>;

function MenuLinksDemo() {
  const [items, setItems] = useState([
    { id: "home", name: "Home", href: "/" },
    { id: "shop", name: "Shop", href: "/shop" },
    { id: "collections", name: "Collections", href: "/collections" },
    { id: "about", name: "About", href: "/about" },
  ]);
  return (
    <AdminOrderedList
      label="Main links"
      items={items}
      onChange={setItems}
      getKey={(item) => item.id}
      getSummary={(item) => ({ title: item.name, detail: item.href })}
      minItems={1}
      createItem={() => ({ id: `n-${items.length}`, name: "", href: "" })}
      addLabel="Add link"
      renderItem={(item, { index }) => (
        <div className="grid gap-4 md:grid-cols-2">
          <AdminTextField
            label="Name"
            value={item.name}
            onChange={(event) =>
              setItems((current) =>
                current.map((row, slot) =>
                  slot === index ? { ...row, name: event.target.value } : row,
                ),
              )
            }
          />
          <AdminTextField
            label="Path"
            value={item.href}
            onChange={(event) =>
              setItems((current) =>
                current.map((row, slot) =>
                  slot === index ? { ...row, href: event.target.value } : row,
                ),
              )
            }
          />
        </div>
      )}
    />
  );
}

export const MenuLinks: Story = {
  args: {
    label: "Main links",
    items: [],
    onChange: () => {},
    getKey: () => "",
    getSummary: () => ({ title: "" }),
    renderItem: () => null,
  },
  render: () => <MenuLinksDemo />,
};
