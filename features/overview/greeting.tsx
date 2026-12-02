import { requireUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";

export async function Greeting() {
  const user = await requireUser();
  const first = user.fullName.split(" ")[0];
  return (
    <p className="text-sm text-muted-foreground">
      Signed in as <span className="font-medium text-foreground">{first}</span> · {ROLE_LABELS[user.role]}
      {user.organisation ? ` at ${user.organisation.name}` : ""}. Figures below are limited to what your role may see.
    </p>
  );
}
