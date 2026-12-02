import type { Database } from "@/types/database";

export type AppRole = Database["public"]["Enums"]["app_role"];

export const ROLE_LABELS: Record<AppRole, string> = {
  super_admin: "Super Admin",
  supplier: "Supplier",
  manufacturer: "Manufacturer",
  warehouse_manager: "Warehouse Manager",
  retailer: "Retailer",
  quality_inspector: "Quality Inspector",
};

export const ALL_ROLES = Object.keys(ROLE_LABELS) as AppRole[];
