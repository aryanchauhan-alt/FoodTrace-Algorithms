"use client";
import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

const NOTICES: Record<string, string> = { "password-updated": "Your password has been updated." };

/** Shows one-off notices passed as ?notice=… after a redirect, then cleans the URL. */
export function NoticeToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const notice = params.get("notice");
  useEffect(() => {
    if (notice && NOTICES[notice]) {
      toast.success(NOTICES[notice]);
      router.replace(pathname);
    }
  }, [notice, pathname, router]);
  return null;
}
