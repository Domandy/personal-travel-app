CREATE TABLE `__new_item_expenses` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`item_id` text,
	`incurred_on` text,
	`created_by` text,
	`category` text DEFAULT 'booking' NOT NULL,
	`label` text,
	`amount_minor` integer NOT NULL,
	`currency` text NOT NULL,
	`paid` integer DEFAULT false NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`item_id`) REFERENCES `itinerary_items`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
-- Existing costs all belong to a plan; carry them over with the plan's trip.
INSERT INTO `__new_item_expenses`("id", "trip_id", "item_id", "incurred_on", "created_by", "category", "label", "amount_minor", "currency", "paid", "position", "created_at")
SELECT e."id", i."trip_id", e."item_id", NULL, NULL, e."category", e."label", e."amount_minor", e."currency", e."paid", e."position", e."created_at"
FROM `item_expenses` e JOIN `itinerary_items` i ON i."id" = e."item_id";--> statement-breakpoint
DROP TABLE `item_expenses`;--> statement-breakpoint
ALTER TABLE `__new_item_expenses` RENAME TO `item_expenses`;--> statement-breakpoint
CREATE INDEX `item_expenses_item_idx` ON `item_expenses` (`item_id`);--> statement-breakpoint
CREATE INDEX `item_expenses_trip_idx` ON `item_expenses` (`trip_id`);--> statement-breakpoint
ALTER TABLE `itinerary_items` ADD `cancelled` integer DEFAULT false NOT NULL;