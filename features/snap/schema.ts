import { z } from "zod";

export const TEST_TYPES = ["microbial", "chemical", "allergen", "physical", "sensory", "moisture", "temperature"] as const;

export const Finding = z.object({
  lot_code: z.string().trim().max(40).default(""),
  product_or_ingredient: z.string().trim().max(120).default(""),
  test_type: z.enum(TEST_TYPES).default("chemical"),
  parameter: z.string().trim().max(120).default(""),
  measured_value: z.number().nullable().default(null),
  unit: z.string().trim().max(20).default(""),
  lower_limit: z.number().nullable().default(null),
  upper_limit: z.number().nullable().default(null),
  lab_name: z.string().trim().max(120).default(""),
  tested_on: z.string().trim().max(30).default(""),
  stated_verdict: z.enum(["pass", "fail", "unclear"]).default("unclear"),
});
export type Finding = z.infer<typeof Finding>;

