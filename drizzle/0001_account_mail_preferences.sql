ALTER TABLE "preference" ADD COLUMN "verification_notices" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "preference" ADD COLUMN "reset_notices" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "preference" ADD COLUMN "reset_links" boolean DEFAULT true NOT NULL;