CREATE TABLE `jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`title` text NOT NULL,
	`notes` text,
	`due_date` text,
	`assignee_email` text,
	`done` integer DEFAULT false NOT NULL,
	`done_by` text,
	`done_at` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `jobs_trip_idx` ON `jobs` (`trip_id`);