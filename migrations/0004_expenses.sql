CREATE TABLE `item_expenses` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`category` text DEFAULT 'booking' NOT NULL,
	`label` text,
	`amount_minor` integer NOT NULL,
	`currency` text NOT NULL,
	`paid` integer DEFAULT false NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `itinerary_items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `item_expenses_item_idx` ON `item_expenses` (`item_id`);--> statement-breakpoint
-- Carry existing single costs over as one expense each.
INSERT INTO `item_expenses` (`id`, `item_id`, `category`, `amount_minor`, `currency`, `paid`, `position`, `created_at`)
SELECT lower(hex(randomblob(16))), `id`, 'booking', `cost_minor`, `cost_currency`, `paid`, 0, `updated_at`
FROM `itinerary_items` WHERE `cost_minor` IS NOT NULL AND `cost_currency` IS NOT NULL;--> statement-breakpoint
ALTER TABLE `itinerary_items` DROP COLUMN `cost_minor`;--> statement-breakpoint
ALTER TABLE `itinerary_items` DROP COLUMN `cost_currency`;--> statement-breakpoint
ALTER TABLE `itinerary_items` DROP COLUMN `paid`;--> statement-breakpoint
ALTER TABLE `vehicles` DROP COLUMN `rego`;