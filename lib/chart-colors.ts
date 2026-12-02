/** Chart colour tokens (plain module so both server and client components get real strings). */
export const SERIES = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"] as const;
export const STATUS = { good: "var(--success)", warning: "var(--warning)", critical: "var(--critical)", neutral: "var(--chart-5)" } as const;
