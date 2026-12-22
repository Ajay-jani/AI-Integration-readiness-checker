import { NotFoundMessage } from "@/components/not-found-message";
import { PublicShell } from "@/components/public-shell";

export const metadata = { title: "Page not found" };

/** Addresses that match no page at all are outside the public layout, so the frame is added here. */
export default function NotFound() {
  return (
    <PublicShell>
      <NotFoundMessage />
    </PublicShell>
  );
}
