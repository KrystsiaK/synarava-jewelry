import type { Meta, StoryObj } from "@storybook/react-vite";

import { WornByYou } from "./worn-by-you";
import type { WornByYouReview } from "@/lib/reviews/worn-by-you";

const seededReviews: WornByYouReview[] = [
  {
    id: "seed-1",
    title: "Quietly beautiful",
    body: "The finish is even better in person and the proportions feel considered.",
    authorFirstName: "Marta",
    photo: { id: "seed-photo-1", width: 800, height: 1000 },
  },
  {
    id: "seed-2",
    title: "Daily wear",
    body: "Soft against the skin — chosen for ordinary days.",
    authorFirstName: "Inês",
    photo: null,
  },
  {
    id: "seed-3",
    title: "A lasting gift",
    body: "Packed with care. Already part of the evening ritual.",
    authorFirstName: "Leo",
    photo: { id: "seed-photo-3", width: 700, height: 900 },
  },
  {
    id: "seed-4",
    title: "Structural intent",
    body: "Not decoration — presence.",
    authorFirstName: "Ana",
    photo: null,
  },
];

const meta = {
  title: "Shop/WornByYou",
  component: WornByYou,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <main className="min-h-screen bg-[#0c0c0d] text-[#F7F7F5]">
        <div className="border-b border-white/10 px-5 py-8 font-sans text-[0.62rem] uppercase tracking-[0.2em] text-white/50 md:px-[4vw]">
          EditShowcase (seeded neighbour)
        </div>
        <Story />
        <div className="border-t border-white/10 px-5 py-8 font-sans text-[0.62rem] uppercase tracking-[0.2em] text-white/50 md:px-[4vw]">
          MaterialLab / Lexicon (seeded neighbour)
        </div>
      </main>
    ),
  ],
  args: {
    reviews: seededReviews,
  },
} satisfies Meta<typeof WornByYou>;

export default meta;
type Story = StoryObj<typeof meta>;

export const HomeStrip: Story = {};

export const AboutStrip: Story = {
  decorators: [
    (Story) => (
      <main className="min-h-screen bg-[#F7F7F5] text-[#171513]">
        <div className="border-b border-[#171513]/12 px-5 py-10 font-serif text-3xl md:px-[4vw]">
          AboutCopy (seeded neighbour)
        </div>
        <Story />
        <div className="border-t border-[#171513]/12 bg-[#0c0c0d] px-5 py-10 font-sans text-[0.62rem] uppercase tracking-[0.2em] text-white/60 md:px-[4vw]">
          MovementStory (seeded neighbour)
        </div>
      </main>
    ),
  ],
};

export const HiddenBelowThreshold: Story = {
  args: {
    reviews: seededReviews.slice(0, 2),
  },
};
