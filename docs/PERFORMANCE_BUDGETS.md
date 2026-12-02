# Frontend & API Performance Budgets

This document outlines the performance latency, loading speed, and asset size budgets for the platform.

## 1. Web Vitals Mobile Target Budgets
To guarantee optimal responsiveness on low-end and mobile devices, we target the following Chrome User Experience (CrUX) and Lighthouse metrics:

| Metric | Target (Good) | Description |
|--------|---------------|-------------|
| **LCP** (Largest Contentful Paint) | **<= 2.5 seconds** | Marks the point when the main content has likely loaded. |
| **INP** (Interaction to Next Paint) | **<= 200 ms** | Measures visual responsiveness to clicks/taps. |
| **CLS** (Cumulative Layout Shift) | **<= 0.1** | Audits visual layout stability to prevent accidental clicks. |

---

## 2. API Latency Target Budgets

To keep interface changes snappy, API response latencies are audited under concurrent load using the performance runner tool:
```bash
npm run perf:budget
```

### Budgets under Concurrency Concat:
- **Search & Product List:** P95 latency **<= 250 ms**.
- **Checkout Submission:** P95 latency **<= 400 ms**.
- **Admin Dashboard Analytics:** P95 latency **<= 600 ms** (using aggregated indexes).

---

## 3. Asset Payload Size Budgets

Keep assets lightweight to avoid network bottlenecks:
- **Total Initial JS Bundle:** <= 150 KB gzipped.
- **Total Initial CSS Bundle:** <= 50 KB gzipped.
- **Product Image Fallbacks:** <= 5 KB (e.g. minified placeholder.jpg is 134 bytes).
