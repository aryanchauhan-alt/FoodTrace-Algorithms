import { requireUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";
import { ProfileForm } from "@/features/settings/profile-form";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[200px_1fr]">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm">{value}</dd>
    </div>
  );
}

export async function AccountPanel() {
  const user = await requireUser();
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-xl border border-border bg-card p-6">
        <h2 className="font-heading text-xl">Profile</h2>
        <p className="mb-5 mt-1 text-sm text-muted-foreground">How your name appears in audit trails and reports.</p>
        <ProfileForm fullName={user.fullName} />
      </section>
      <section className="rounded-xl border border-border bg-card p-6">
        <h2 className="font-heading text-xl">Access</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Roles and organisations are assigned by a super admin and enforced by row-level security in the database.
        </p>
        <dl className="mt-3 divide-y divide-border">
          <Row label="Email" value={user.email} />
          <Row label="Role" value={ROLE_LABELS[user.role]} />
          <Row label="Organisation" value={user.organisation ? `${user.organisation.name} (${user.organisation.code})` : "Not linked"} />
        </dl>
      </section>
    </div>
  );
}
