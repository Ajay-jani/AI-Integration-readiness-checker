CREATE TABLE "admins" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_login_at" timestamp with time zone,
	CONSTRAINT "admins_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" text PRIMARY KEY NOT NULL,
	"assessment_id" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"consent" boolean NOT NULL,
	"consent_text" text NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"email_status" text DEFAULT 'pending' NOT NULL,
	"email_error" text,
	"walkthrough_requested_at" timestamp with time zone,
	"walkthrough_notify_status" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "business_type" text;--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "objective" text;--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "origin" text DEFAULT 'admin' NOT NULL;--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "ip_hash" text;--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "readiness_score" integer;--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "readiness" jsonb;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_assessment_id_assessments_id_fk" FOREIGN KEY ("assessment_id") REFERENCES "public"."assessments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "leads_assessment_unique" ON "leads" USING btree ("assessment_id");--> statement-breakpoint
CREATE INDEX "leads_created_idx" ON "leads" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "assessments_ip_idx" ON "assessments" USING btree ("ip_hash","created_at");