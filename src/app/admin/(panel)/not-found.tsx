import Link from "next/link";
import { EmptyState } from "@/components/ui";

export default function NotFound() {
  return (
    <EmptyState title="This scan doesn't exist" action={<Link href="/admin" className="t-btn t-btn--gold">See all scans</Link>}>
      The link may be incomplete, or the scan was deleted for good.
    </EmptyState>
  );
}
