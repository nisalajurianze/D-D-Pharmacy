# Performance And Mobile Notes

- Store and admin apps use Vite, React lazy routes, plain CSS, and lucide icons only.
- No heavy carousel, parallax, animation, or chart library is included.
- Horizontal product sections use native CSS overflow and scroll snap.
- Search and filters debounce before API calls.
- Product/category images use fixed aspect ratios to avoid layout shift.
- Product cards and detail galleries request responsive Cloudinary variants with async decoding.
- Recently viewed products are stored locally and rendered without extra API round trips.
- Backend list routes are paginated.
- Search fields and analytics-critical fields have MongoDB indexes.
- Analytics endpoints use MongoDB aggregation instead of heavy frontend calculations.
- Admin tables collapse into cards on mobile.
- Skeleton states are included for product grids and admin resource tables.
