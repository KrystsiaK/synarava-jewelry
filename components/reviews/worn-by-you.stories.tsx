import type { Meta, StoryObj } from "@storybook/react-vite";

import { WornByYou } from "./worn-by-you";
import type { WornByYouReview } from "@/lib/reviews/worn-by-you";

const product = { slug: "gala-bracelet", title: "Gala Bracelet", image: "/og-default.jpg" };
const seededReviews: WornByYouReview[] = [
  ["Marta", "The finish is even better in person and the proportions feel considered."],
  ["Inês", "Soft against the skin — chosen for ordinary days."],
  ["Leo", "Packed with care. Already part of the evening ritual."],
  ["Ana", "Not decoration — presence."],
].map(([authorFirstName, quote], index) => ({
  id: `seed-${index}`,
  quote,
  authorFirstName,
  rating: 5,
  product,
}));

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
