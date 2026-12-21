import Image from "next/image";
import { LoginForm } from "./form";

export const metadata = { title: "Admin sign in" };

export default function AdminLoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <div className="w-full max-w-sm rounded-[var(--radius-lg)] border border-line bg-surface p-8 shadow-card">
        <Image src="/brand/encircle-logo.svg" alt="Encircle Technologies" width={120} height={58} unoptimized className="h-10 w-auto" />
        <h1 className="h-display mt-6 text-[24px]">Team sign in</h1>
        <p className="mt-2 text-[14px] text-secondary">For the Encircle team: leads, scans and full technical reports.</p>
        <LoginForm />
      </div>
    </main>
  );
}
