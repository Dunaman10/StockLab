CREATE TYPE "public"."condition_status" AS ENUM('BARU', 'TERBUKA', 'BEKAS', 'HABIS');--> statement-breakpoint
CREATE TYPE "public"."item_category" AS ENUM('CONSUMABLE', 'RETURNABLE');--> statement-breakpoint
CREATE TYPE "public"."location_type" AS ENUM('CABINET', 'DRAWER');--> statement-breakpoint
CREATE TYPE "public"."tx_type" AS ENUM('IN', 'OUT_USE', 'BORROW', 'RETURN', 'OPEN_BOTTLE', 'FINISH_BOTTLE', 'TRANSFER', 'OPNAME_ADJUST');--> statement-breakpoint
CREATE TYPE "public"."uncountable_status" AS ENUM('TERSEDIA', 'SEDIKIT', 'HABIS');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('ADMIN', 'RESEARCHER');--> statement-breakpoint
CREATE TABLE "items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"category" "item_category" DEFAULT 'CONSUMABLE' NOT NULL,
	"quantity" numeric(12, 2) DEFAULT '0' NOT NULL,
	"unit" varchar(64) DEFAULT 'pcs' NOT NULL,
	"package_size" numeric(12, 2),
	"package_unit" varchar(32),
	"open_remaining" numeric(12, 2),
	"condition_status" "condition_status" DEFAULT 'BARU' NOT NULL,
	"is_uncountable" boolean DEFAULT false NOT NULL,
	"uncountable_status" "uncountable_status",
	"owner_label" varchar(128) DEFAULT 'Umum Lab' NOT NULL,
	"min_stock" numeric(12, 2) DEFAULT '1' NOT NULL,
	"notes" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"type" "location_type" NOT NULL,
	"parent_id" uuid,
	"qr_code" varchar(128) NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "locations_qr_code_unique" UNIQUE("qr_code")
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"role" "user_role" DEFAULT 'RESEARCHER' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_tx_id" uuid,
	"item_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "tx_type" NOT NULL,
	"quantity_delta" numeric(12, 2) DEFAULT '0' NOT NULL,
	"usage_amount" numeric(12, 2),
	"usage_unit" varchar(32),
	"from_location_id" uuid,
	"to_location_id" uuid,
	"research_activity" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transactions_client_tx_id_unique" UNIQUE("client_tx_id")
);
--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_parent_id_locations_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_from_location_id_locations_id_fk" FOREIGN KEY ("from_location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_to_location_id_locations_id_fk" FOREIGN KEY ("to_location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;