ALTER TABLE "payment_links" ADD COLUMN "banner_image_url" text;
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "avatar_image_url" text;
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "preview_image_urls_json" text;
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "checkout_theme" text NOT NULL DEFAULT 'dark';
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "vitrine_display_name" text;
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "vitrine_rating_label" text;
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "vitrine_content_label" text;
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN "banner_asset_id";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN "preview_asset_ids_json";
