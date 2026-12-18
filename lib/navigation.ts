import type { AppRole } from "@/lib/roles";

export type NavItem = {
  href: string;
  label: string;
  icon: string; // lucide icon name, resolved in the client sidebar
  roles: AppRole[] | "all";
};
export type NavGroup = { label: string; items: NavItem[]; collapsed?: boolean };

const INTERNAL_ROLES: AppRole[] = ["super_admin", "quality_inspector", "manufacturer", "warehouse_manager"];

/**
 * Application navigation. Visibility by role is a UX convenience; RLS decides what data a role can read.
 * Modules are added here as each phase ships them (no placeholder pages).
 */
export const NAV: NavGroup[] = [
  {
    label: "Ask AI",
    items: [
      { href: "/app/copilot", label: "Copilot", icon: "Sparkles", roles: "all" },
      { href: "/app/snap", label: "Snap-to-Recall", icon: "ScanLine", roles: INTERNAL_ROLES },
    ],
  },
  {
    label: "Safety",
    items: [
      { href: "/app", label: "Overview", icon: "LayoutDashboard", roles: "all" },
      { href: "/app/trace", label: "Trace", icon: "Network", roles: [...INTERNAL_ROLES, "supplier"] },
      { href: "/app/risk", label: "Risk radar", icon: "Radar", roles: ["super_admin", "quality_inspector", "manufacturer", "supplier"] },
      { href: "/app/recalls", label: "Recalls", icon: "ShieldAlert", roles: "all" },
      { href: "/app/algorithms", label: "Algorithms Lab", icon: "Cpu", roles: "all" },
      { href: "/app/supply-chain-3d", label: "3D world", icon: "Globe", roles: INTERNAL_ROLES },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/app/ingredient-lots", label: "Incoming lots", icon: "Boxes", roles: ["super_admin", "quality_inspector", "manufacturer", "supplier"] },
      { href: "/app/production", label: "Production", icon: "Factory", roles: [...INTERNAL_ROLES, "supplier"] },
      { href: "/app/quality", label: "Lab tests", icon: "FlaskConical", roles: [...INTERNAL_ROLES, "supplier"] },
      { href: "/app/inventory", label: "Stock", icon: "ClipboardCheck", roles: INTERNAL_ROLES },
      { href: "/app/shipments", label: "Shipments", icon: "Truck", roles: [...INTERNAL_ROLES, "retailer"] },
    ],
  },
  {
    label: "Directory",
    collapsed: true,
    items: [
      { href: "/app/farms", label: "Farms", icon: "Sprout", roles: "all" },
      { href: "/app/suppliers", label: "Suppliers", icon: "Leaf", roles: [...INTERNAL_ROLES, "supplier"] },
      { href: "/app/ingredients", label: "Ingredients", icon: "Wheat", roles: "all" },
      { href: "/app/products", label: "Products", icon: "Package", roles: "all" },
      { href: "/app/finished-lots", label: "Finished lots", icon: "Box", roles: "all" },
      { href: "/app/warehouses", label: "Warehouses", icon: "Warehouse", roles: INTERNAL_ROLES },
      { href: "/app/retailers", label: "Retailers", icon: "Store", roles: [...INTERNAL_ROLES, "retailer"] },
    ],
  },
];

export function navForRole(role: AppRole): NavGroup[] {
  return NAV.map((g) => ({
    ...g,
    items: g.items.filter((i) => i.roles === "all" || i.roles.includes(role)),
  })).filter((g) => g.items.length > 0);
}

export { INTERNAL_ROLES };
