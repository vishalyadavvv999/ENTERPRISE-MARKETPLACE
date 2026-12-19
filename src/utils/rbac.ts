import type { AccountStatus, StaffPermission, StaffRole, User, UserRole } from '../types';

export const STAFF_ROLES: StaffRole[] = [
  'admin',
  'manager',
  'catalogue_manager',
  'auction_manager',
  'accounts_manager',
  'support_staff',
];

export const ALL_STAFF_PERMISSIONS: { id: StaffPermission; label: string; desc: string }[] = [
  {
    id: 'manage_auctions',
    label: 'Manage Auctions & Submissions',
    desc: 'Approve marketplace-to-auction submissions, manage live/upcoming lots & bids',
  },
  {
    id: 'manage_catalogues',
    label: 'Catalogue Reader & Versioning',
    desc: 'Upload, parse, version, restore, attach documents & publish catalogues',
  },
  {
    id: 'verify_emd',
    label: 'Verify Pre-Bid EMD',
    desc: 'Review NEFT/RTGS/BG EMD records and authorize bidders for live auctions',
  },
  {
    id: 'manage_accounts',
    label: 'Accounts, Revenue & Plans',
    desc: 'Verify UTR invoices, manage payment gateway settings, memberships & packages',
  },
  {
    id: 'moderate_listings',
    label: 'Moderate Free Marketplace Ads',
    desc: 'Approve/reject seller ads, review listing abuse reports & restore trash',
  },
  {
    id: 'manage_enquiries',
    label: 'Enquiries & Logistics Desk',
    desc: 'Handle Central Enquiries Hub follow-ups, auction leads & inspection/logistics',
  },
  {
    id: 'manage_users',
    label: 'Verify Users & Corporate KYC',
    desc: 'Approve corporate KYC documents and manage buyer/seller verification',
  },
  {
    id: 'manage_content',
    label: 'Categories, Contact & Ads',
    desc: 'Manage industrial categories, official contact info & ad campaigns',
  },
  {
    id: 'view_reports',
    label: 'Analytics, Ecosystem & Audit Logs',
    desc: 'View enterprise architecture hub, audit logs & cross-module reports',
  },
];

export const ROLE_DEFAULT_PERMISSIONS: Record<UserRole, StaffPermission[]> = {
  buyer: [],
  seller: [],
  both: [],
  admin: ALL_STAFF_PERMISSIONS.map((p) => p.id),
  manager: [
    'manage_auctions',
    'manage_catalogues',
    'moderate_listings',
    'manage_enquiries',
    'manage_users',
    'manage_content',
    'view_reports',
  ],
  catalogue_manager: ['manage_catalogues', 'manage_content', 'view_reports'],
  auction_manager: ['manage_auctions', 'manage_catalogues', 'moderate_listings', 'view_reports'],
  accounts_manager: ['verify_emd', 'manage_accounts', 'view_reports'],
  support_staff: ['manage_enquiries', 'moderate_listings', 'manage_users', 'view_reports'],
};

export const ROLE_LABELS: Record<UserRole, string> = {
  buyer: 'Buyer',
  seller: 'Seller',
  both: 'Buyer + Seller',
  admin: 'Super Admin',
  manager: 'Manager',
  catalogue_manager: 'Catalogue Manager',
  auction_manager: 'Auction Manager',
  accounts_manager: 'Accounts Manager',
  support_staff: 'Support Staff',
};

const USER_ROLE_ALIASES: Record<string, UserRole> = {
  buyer: 'buyer',
  seller: 'seller',
  both: 'both',
  dual: 'both',
  'dual trade': 'both',
  dual_trade: 'both',
  'dual-trade': 'both',
  'buyer + seller': 'both',
  'buyer+seller': 'both',
  buyer_seller: 'both',
  'buyer-seller': 'both',
  'buyer/seller': 'both',
  'buyer and seller': 'both',
  'buyer & seller': 'both',
  admin: 'admin',
  'super admin': 'admin',
  superadmin: 'admin',
  super_admin: 'admin',
  'super-admin': 'admin',
  manager: 'manager',
  catalogue_manager: 'catalogue_manager',
  'catalogue manager': 'catalogue_manager',
  'catalogue-manager': 'catalogue_manager',
  auction_manager: 'auction_manager',
  'auction manager': 'auction_manager',
  'auction-manager': 'auction_manager',
  accounts_manager: 'accounts_manager',
  'accounts manager': 'accounts_manager',
  'accounts-manager': 'accounts_manager',
  support_staff: 'support_staff',
  'support staff': 'support_staff',
  'support-staff': 'support_staff',
};

export function normalizeUserRole(raw: unknown, fallback: UserRole = 'buyer'): UserRole {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  return USER_ROLE_ALIASES[cleaned] || fallback;
}

export function normalizeSelfSelectableRole(raw: unknown): 'buyer' | 'seller' | 'both' {
  const normalized = normalizeUserRole(raw, 'buyer');
  if (normalized === 'seller' || normalized === 'both') return normalized;
  return 'buyer';
}

export function normalizeAccountStatus(
  raw: unknown,
  fallback: AccountStatus = 'pending'
): AccountStatus {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'verified' || cleaned === 'active' || cleaned === 'approved') return 'verified';
  if (cleaned === 'suspended' || cleaned === 'disabled' || cleaned === 'blocked') return 'suspended';
  if (cleaned === 'pending') return 'pending';
  return fallback;
}

export function isStaffRole(role?: UserRole | string | null): role is StaffRole {
  return Boolean(role && (STAFF_ROLES as string[]).includes(role));
}

export function isBuyerCapableRole(role?: UserRole | string | null): boolean {
  return role === 'buyer' || role === 'both';
}

export function isSellerCapableRole(role?: UserRole | string | null): boolean {
  return role === 'seller' || role === 'both';
}

export function getDashboardPath(role?: UserRole | string | null): string {
  if (isStaffRole(role)) return '/dashboard/admin';
  if (role === 'both') return '/dashboard/both';
  if (role === 'seller') return '/dashboard/seller';
  return '/dashboard/buyer';
}

export function canAccessDashboardPath(
  role: UserRole | string | undefined | null,
  pathname: string
): boolean {
  if (!role) return false;
  if (pathname.startsWith('/dashboard/admin')) return isStaffRole(role);
  if (pathname.startsWith('/dashboard/both')) return role === 'both';
  if (pathname.startsWith('/dashboard/seller')) return role === 'seller';
  if (pathname.startsWith('/dashboard/buyer')) return role === 'buyer';
  return true;
}

export function getEffectivePermissions(user?: Pick<User, 'role' | 'permissions'> | null): StaffPermission[] {
  if (!user) return [];
  if (user.role === 'admin') return ALL_STAFF_PERMISSIONS.map((p) => p.id);
  if (!isStaffRole(user.role)) return [];
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions as StaffPermission[];
  }
  return ROLE_DEFAULT_PERMISSIONS[user.role] || [];
}

export function hasPermission(
  user: Pick<User, 'role' | 'permissions'> | null | undefined,
  ...required: StaffPermission[]
): boolean {
  if (!user || !isStaffRole(user.role)) return false;
  if (user.role === 'admin') return true;
  if (required.length === 0) return true;
  const effective = getEffectivePermissions(user);
  return required.some((perm) => effective.includes(perm));
}
