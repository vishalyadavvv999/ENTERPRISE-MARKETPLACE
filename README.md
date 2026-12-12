# GLOBAL E-MARKETPLACE — Industrial & International B2B Trade Platform

A full-stack B2B industrial marketplace built with **React 19**, **TypeScript**, **Tailwind CSS v4**, **Express**, and **MongoDB / Mongoose** (with local file-store fallback when `MONGODB_URI` is unset). Designed for domestic and international manufacturers, exporters, traders, suppliers, and industrial buyers with free launch access.

Official Partner Portal for Official E-Auctions: [https://www.globaleauctions.in](https://www.globaleauctions.in)

---

## Key Features

- **Public Industrial & Global Trade Marketplace**:
  - Rotating 5-slide CMS homepage hero (`5000ms` transitions) with quick search and category discovery.
  - Multi-filter product discovery by category, subcategory, price, currency (`INR`, `USD`, `EUR`, `AED`, `GBP`), Incoterms (`Local`, `FOB`, `CIF`, `EXW`, `CFR`, `DDP`), origin country, and verified exporters.
  - Buyer Requirements (RFQs) discovery, Verified Suppliers directory, International Business Opportunities showcase, and direct Buyer Enquiry & Quotation flows.
- **Streamlined Portals**:
  - **Buyer Portal**: Overview, Enquired Products, Saved Items, Buying Requirements (RFQs), Quotations, Profile Settings, and Notifications.
  - **Seller Portal**: Overview, Add Product (3-Step Wizard), My Products, Enquiries & Quotations, Company Profile, and Verification & Settings.
  - **Admin Panel (4 Primary Sections)**:
    1. **Dashboard**: Live DB KPIs, 14-day registration & listing trends, popular categories, recent activity, and quick actions.
    2. **User Management**: Buyers, Sellers, Buyer+Seller accounts, KYC approvals, suspend/restore actions, detailed user dossiers, and `.xlsx` export.
    3. **Marketplace Management**: Product approvals & editing, category/subcategory CRUD, buyer RFQs, enquiries, quotations, and reported listings moderation.
    4. **Website & Settings**: 5-banner CMS, featured listings/categories, branding & content, contact configuration, broadcast notifications, Excel exports, server-side activity logs & live session monitor, admin permissions, recycle bin, and full source ZIP backup (`/api/export-zip`).
- **Server-Side Activity & Session Tracking**:
  - Database-backed audit trails (`ActivityLog`) and session records (`UserSession`) tracking `active`, `logged_out`, and `expired` sessions with automatic inactivity expiry.
- **Free Launch Policy**:
  - `FREE_MARKETPLACE_LAUNCH=true` keeps registration, product posting, RFQs, and buyer-seller enquiries free while keeping financial/auction mutation modules gated (`HTTP 403`) without deleting historical records or codebase modules.

---

## Local Development

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in your credentials (`MONGODB_URI`, `JWT_SECRET`, etc.).

3. **Run development server** (Port 3000):
   ```bash
   npm run dev
   ```

4. **Type-check and build**:
   ```bash
   npm run lint
   npm run build
   ```

---

## Deployment

### Render (Full-Stack Node + Vite Build)
- Uses `/render.yaml` (`npm install && npm run build`, starts with `npx tsx server.ts`, health check `/api/health`).
- Set `MONGODB_URI` and `JWT_SECRET` in Render Environment Variables. Set `VITE_API_BASE_URL=/api`.

### Vercel (Frontend Hosting + External API)
- Uses `/vercel.json` with SPA rewrites and `dist` output.
- Configure `VITE_API_BASE_URL` pointing to your deployed Node backend API URL (e.g., `https://your-render-service.onrender.com/api`).

---

## Source Backup

Administrators can download a clean source archive from **Website & Settings** in the Admin Panel or via `GET /api/export-zip` with an authenticated Admin session.
