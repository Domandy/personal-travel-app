CREATE TABLE `memories` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`kind` text NOT NULL,
	`day` text NOT NULL,
	`taken_time` text,
	`item_id` text,
	`text` text,
	`content_type` text,
	`bytes` integer,
	`width` integer,
	`height` integer,
	`duration_sec` real,
	`has_thumb` integer DEFAULT false NOT NULL,
	`ready` integer DEFAULT false NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`item_id`) REFERENCES `itinerary_items`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `memories_trip_day_idx` ON `memories` (`trip_id`,`day`);--> statement-breakpoint
CREATE INDEX `memories_item_idx` ON `memories` (`item_id`);