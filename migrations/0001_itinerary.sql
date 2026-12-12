CREATE TABLE `itinerary_items` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`type` text DEFAULT 'activity' NOT NULL,
	`title` text NOT NULL,
	`day` text NOT NULL,
	`start_time` text,
	`end_day` text,
	`end_time` text,
	`location` text,
	`url` text,
	`confirmation` text,
	`notes` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `itinerary_trip_day_idx` ON `itinerary_items` (`trip_id`,`day`);