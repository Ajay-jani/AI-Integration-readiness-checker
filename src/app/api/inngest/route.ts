import { serve } from "inngest/next";
import { functions, inngest } from "@/lib/pipeline/inngest";

// Inngest calls this endpoint to run each pipeline step. Requests are signed (INNGEST_SIGNING_KEY) in production.
export const maxDuration = 300; // Vercel Hobby maximum; each step finishes well inside it
export const { GET, POST, PUT } = serve({ client: inngest, functions });
