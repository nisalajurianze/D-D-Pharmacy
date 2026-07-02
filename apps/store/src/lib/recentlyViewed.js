const STORAGE_KEY = "pharmacy-recent-products";
const MAX_ITEMS = 10;

export function getRecentlyViewedProducts() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => item?._id && item?.name).slice(0, MAX_ITEMS) : [];
  } catch {
    return [];
  }
}

export function rememberRecentlyViewedProduct(product) {
  if (!product?._id) return;

  const image = product.images?.[0];
  const entry = {
    _id: product._id,
    slug: product.slug,
    name: product.name,
    price: product.price,
    compareAtPrice: product.compareAtPrice,
    stockStatus: product.stockStatus,
    isPrescriptionRequired: product.isPrescriptionRequired,
    isSpecialOffer: product.isSpecialOffer,
    discountBadge: product.discountBadge,
    category: product.category ? { name: product.category.name } : undefined,
    images: image?.url ? [{ url: image.url, alt: image.alt || product.name }] : []
  };

  const current = getRecentlyViewedProducts().filter((item) => item._id !== product._id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify([entry, ...current].slice(0, MAX_ITEMS)));
}
