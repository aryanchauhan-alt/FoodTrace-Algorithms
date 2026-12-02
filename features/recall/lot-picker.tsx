"use client";
import { useRouter } from "next/navigation";
import { selectClass } from "@/components/forms/form-dialog";

export function LotPicker({ options, value }: { options: { id: string; code: string; ingredient: string; supplier: string; status: string }[]; value?: string }) {
  const router = useRouter();
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">Ingredient lot to investigate</span>
      <select className={selectClass} value={value ?? ""} onChange={(e) => router.push(`/app/recalls/simulate?lot=${e.target.value}`)}>
        <option value="" disabled>Choose a lot…</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.status === "quarantined" ? "⚠ " : ""}{o.code} · {o.ingredient} · {o.supplier}</option>)}
      </select>
    </label>
  );
}
