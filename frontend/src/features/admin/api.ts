"use client";

import type { Order, OrderStatus } from "@/features/checkout/api";
import { storeApi } from "@/lib/api/store-api";

/** Calls to /admin/*. The API checks the admin role on every one of them; hiding links in the UI is only a convenience. */

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

// ---------- dashboard ----------

export interface Dashboard {
  days: number;
  timezone: string;
  kpis: {
    revenue: number;
    revenuePrevious: number;
    orders: number;
    ordersPrevious: number;
    averageOrderValue: number;
    newCustomers: number;
    newCustomersPrevious: number;
    awaitingPayment: number;
  };
  series: { date: string; revenue: number; orders: number }[];
  statusCounts: { status: OrderStatus; count: number }[];
  topProducts: { productId: number | null; name: string; sku: string; units: number; revenue: number }[];
  lowStock: { id: number; name: string; sku: string; available: number }[];
  recentOrders: { orderNumber: string; customer: string; grandTotal: number; status: OrderStatus; createdAt: string }[];
}

// ---------- products ----------

export interface AdminImage {
  url: string;
  alt: string;
  width: number;
  height: number;
}

export interface AdminSpec {
  label: string;
  value: string;
}

export interface AdminProductSummary {
  id: number;
  slug: string;
  sku: string;
  name: string;
  brand: string;
  category: { slug: string; name: string };
  price: number;
  compareAtPrice: number | null;
  quantity: number;
  reserved: number;
  available: number;
  isActive: boolean;
  isFeatured: boolean;
  image: string | null;
  updatedAt: string;
}

export interface AdminProduct extends AdminProductSummary {
  description: string;
  highlights: string[];
  specifications: AdminSpec[];
  images: AdminImage[];
  createdAt: string;
}

export interface ProductInput {
  name: string;
  slug?: string;
  sku: string;
  brand: string;
  category: string;
  price: number;
  compareAtPrice: number | null;
  quantity: number;
  description: string;
  highlights: string[];
  specifications: AdminSpec[];
  images: AdminImage[];
  isActive: boolean;
  isFeatured: boolean;
}

export interface ProductListQuery {
  q?: string;
  category?: string;
  status?: "all" | "active" | "archived";
  stock?: "all" | "low" | "out";
  sort?: "updated" | "name" | "price_asc" | "price_desc" | "stock";
  page?: number;
}

// ---------- orders, customers, coupons ----------

export interface AdminOrderSummary {
  orderNumber: string;
  status: OrderStatus;
  customerName: string;
  contactEmail: string;
  itemCount: number;
  grandTotal: number;
  createdAt: string;
}

export interface AdminOrder extends Order {
  customer: { id: number; fullName: string; email: string } | null;
  nextStatuses: OrderStatus[];
}

export interface AdminCustomer {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  role: "customer" | "admin";
  isActive: boolean;
  orderCount: number;
  totalSpent: number;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface Coupon {
  id: number;
  code: string;
  description: string | null;
  discountType: "percent" | "fixed";
  value: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  usageLimit: number | null;
  perUserLimit: number | null;
  usedCount: number;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
}

export interface CouponInput {
  code: string;
  description?: string;
  discountType: "percent" | "fixed";
  value: number;
  minOrderAmount?: number;
  maxDiscountAmount?: number;
  usageLimit?: number;
  perUserLimit?: number;
  startsAt?: string;
  endsAt?: string;
  isActive: boolean;
}

const UPLOAD_TIMEOUT_MS = 30_000;

export const adminApi = {
  dashboard: (days: number) => storeApi<Dashboard>("/admin/dashboard", { query: { days } }),

  products: (query: ProductListQuery) => storeApi<Page<AdminProductSummary>>("/admin/products", { query: { ...query, pageSize: 20 } as Record<string, string | number> }),
  product: (id: number) => storeApi<AdminProduct>(`/admin/products/${id}`),
  createProduct: (body: ProductInput) => storeApi<AdminProduct>("/admin/products", { method: "POST", body }),
  updateProduct: (id: number, body: ProductInput) => storeApi<AdminProduct>(`/admin/products/${id}`, { method: "PUT", body }),
  patchProduct: (id: number, body: Partial<Pick<AdminProduct, "isActive" | "isFeatured" | "quantity">>) =>
    storeApi<AdminProductSummary>(`/admin/products/${id}`, { method: "PATCH", body }),
  brands: () => storeApi<{ name: string; productCount: number }[]>("/admin/brands"),
  categories: () => storeApi<{ slug: string; name: string; isActive: boolean; productCount: number }[]>("/admin/categories"),
  upload: (file: File) => {
    const body = new FormData();
    body.append("file", file);
    return storeApi<{ url: string; width: number; height: number }>("/admin/uploads", { method: "POST", body, timeoutMs: UPLOAD_TIMEOUT_MS });
  },

  orders: (query: { q?: string; status?: string; page?: number }) =>
    storeApi<Page<AdminOrderSummary>>("/admin/orders", { query: { ...query, pageSize: 20 } as Record<string, string | number> }),
  order: (orderNumber: string) => storeApi<AdminOrder>(`/admin/orders/${encodeURIComponent(orderNumber)}`),
  setOrderStatus: (orderNumber: string, status: OrderStatus) =>
    storeApi<AdminOrder>(`/admin/orders/${encodeURIComponent(orderNumber)}/status`, { method: "POST", body: { status } }),

  customers: (query: { q?: string; role?: string; page?: number }) =>
    storeApi<Page<AdminCustomer>>("/admin/customers", { query: { ...query, pageSize: 20 } as Record<string, string | number> }),
  setCustomerActive: (id: number, isActive: boolean) => storeApi<AdminCustomer>(`/admin/customers/${id}`, { method: "PATCH", body: { isActive } }),

  coupons: () => storeApi<Coupon[]>("/admin/coupons"),
  createCoupon: (body: CouponInput) => storeApi<Coupon>("/admin/coupons", { method: "POST", body }),
  patchCoupon: (id: number, body: Partial<Pick<Coupon, "isActive" | "description" | "usageLimit" | "endsAt">>) =>
    storeApi<Coupon>(`/admin/coupons/${id}`, { method: "PATCH", body }),
};
