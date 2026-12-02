import type { SimpleColumn } from "@/components/data/simple-table";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { TL } from "@/components/data/tl";
import { fmtDateTime, fmtInt } from "@/lib/format";
import { href } from "@/lib/links";
import type { Database } from "@/types/database";

type Tracking = Database["public"]["Views"]["v_shipment_tracking"]["Row"];

export function shipmentColumns(show: { origin?: boolean; destination?: boolean } = { origin: true, destination: true }): SimpleColumn<Tracking>[] {
  return [
    { header: "Shipment", cell: (s) => <TL href={href.shipment(s.id!)}><Code>{s.shipment_code}</Code></TL> },
    ...(show.origin ? [{ header: "From", cell: (s: Tracking) => <TL href={href.warehouse(s.warehouse_id!)}>{s.warehouse_name}</TL> }] : []),
    ...(show.destination ? [{ header: "To", cell: (s: Tracking) => <TL href={href.retailer(s.retailer_id!)}>{s.retailer_name}</TL> }] : []),
    { header: "Dispatched", cell: (s) => fmtDateTime(s.dispatched_at ?? s.planned_dispatch_at) },
    { header: "Units", cell: (s) => fmtInt(s.units) },
    { header: "Cold chain", cell: (s) => s.is_refrigerated ? (s.has_temperature_excursion ? <StatusBadge status="excursion" tone="critical" /> : `${s.min_temp_c}–${s.max_temp_c} °C`) : "—" },
    { header: "Status", cell: (s) => <span className="inline-flex gap-1.5"><StatusBadge status={s.status} />{s.is_late && s.status === "delivered" && <StatusBadge status="late" tone="warning" />}</span> },
  ];
}
