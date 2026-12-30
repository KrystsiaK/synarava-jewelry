import { Images, Plus } from "lucide-react";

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
    <div className="adm-pe-card adm-pe-cover" data-component="ProductCoverCard">
      <h3 className="adm-pe-card__title">
        <Images aria-hidden="true" />Photos
        {media.length > 0 ? <span className="adm-pe-card__count">{media.length}</span> : null}
      </h3>
      {coverUrl ? <img className="adm-pe-cover__main" src={sizedImage(coverUrl, 700)} alt="Catalog cover" /> : null}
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
