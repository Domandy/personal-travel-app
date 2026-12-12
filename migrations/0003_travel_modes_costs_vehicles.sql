CREATE TABLE `vehicles` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_email` text NOT NULL,
	`name` text NOT NULL,
	`kind` text DEFAULT 'car' NOT NULL,
	`powertrain` text,
	`rego` text,
	`notes` text,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `vehicles_owner_idx` ON `vehicles` (`owner_email`);--> statement-breakpoint
ALTER TABLE `itinerary_items` ADD `mode` text;--> statement-breakpoint
ALTER TABLE `itinerary_items` ADD `from_place` text;--> statement-breakpoint
ALTER TABLE `itinerary_items` ADD `to_place` text;--> statement-breakpoint
ALTER TABLE `itinerary_items` ADD `details` text;--> statement-breakpoint
ALTER TABLE `itinerary_items` ADD `cost_minor` integer;--> statement-breakpoint
ALTER TABLE `itinerary_items` ADD `cost_currency` text;--> statement-breakpoint
ALTER TABLE `itinerary_items` ADD `paid` integer DEFAULT false NOT NULL;