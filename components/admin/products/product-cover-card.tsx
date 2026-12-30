import { Plus } from "lucide-react";

import { sizedImage } from "@/components/admin/products/product-helpers";
import type { ProductRecord } from "@/components/admin/products/product-types";

/* eslint-disable @next/next/no-img-element -- admin previews of CDN files, resized by URL */
export function ProductCoverCard({ media, coverUrl, onManage }: {
  media: ProductRecord["media"];
  coverUrl: string;
  onManage: () => void;
}) {
  const others = media.filter((item) => item.url !== coverUrl);
  return (
    <div className="adm-section-card adm-pe-cover" data-component="ProductCoverCard">
      {coverUrl ? (
        <div className="adm-pe-cover__main">
          <img src={sizedImage(coverUrl, 700)} alt="Catalog cover" />
          <span>Main photo</span>
        </div>
      ) : null}
      <div className="adm-pe-cover__strip">
        {others.slice(0, 3).map((item) => (
          <img key={item.id} src={sizedImage(item.url, 200)} alt={item.alt ?? ""} loading="lazy" />
        ))}
        <button type="button" className="adm-pe-cover__add" onClick={onManage} aria-label="Manage photos" title="Manage photos">
          <Plus aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
