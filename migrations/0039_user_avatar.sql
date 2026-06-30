ALTER TABLE "users" ADD COLUMN "avatar_asset_id" uuid REFERENCES "link_assets"("id");
