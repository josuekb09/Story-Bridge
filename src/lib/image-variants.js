// Small, pre-generated image variants (scripts/make-image-variants.mjs) so phones do not
// download 1280 px photos for 46 px thumbnails or 150 px cards.
import AFRICA_IMAGES from '../data/africa-images.json' with { type: 'json' };

const slug = value => String(value).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\.[a-z0-9]+$/i, '').split('/').pop().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

// 160×160 square thumbnail for a showcase culture photo, or '' when there is none.
export function cultureThumb(id) {
  return AFRICA_IMAGES[id] ? `/assets/photos/thumbs/${id}-160.webp` : '';
}

// Museum object photos (large JPEGs): 480 and 960 px WebP versions with the same aspect.
export function objectImage(src) {
  if (!/^\/assets\/photos\/lulua\/web\//.test(src || '')) return { src, srcSet: undefined };
  const base = `/assets/photos/lulua/web/${slug(src)}`;
  return { src: `${base}-960.webp`, srcSet: `${base}-480.webp 480w, ${base}-960.webp 960w` };
}

export const variantSlug = slug;
