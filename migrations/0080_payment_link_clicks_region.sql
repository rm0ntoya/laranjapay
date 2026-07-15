-- Estado (UF) do clique quando o país é Brasil — ipinfo Lite (usado pro país)
-- não cobre região; complementado via ip-api.com só para tráfego BR.
ALTER TABLE "payment_link_clicks" ADD COLUMN "region_code" text;
--> statement-breakpoint
ALTER TABLE "payment_link_clicks" ADD COLUMN "region_name" text;
