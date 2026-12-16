CREATE TABLE `packing_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`list_id` text NOT NULL,
	`name` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`list_id`) REFERENCES `packing_lists`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `packing_categories_list_idx` ON `packing_categories` (`list_id`);--> statement-breakpoint
ALTER TABLE `packing_items` ADD `category_id` text REFERENCES packing_categories(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `packing_items` ADD `position` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Keep everyone's current categories: each preset a list uses becomes one of that list's own categories.
INSERT INTO `packing_categories` (`id`, `list_id`, `name`, `position`, `created_at`, `updated_at`)
SELECT
	lower(hex(randomblob(16))),
	`list_id`,
	CASE `category`
		WHEN 'clothes' THEN 'Clothes'
		WHEN 'toiletries' THEN 'Toiletries'
		WHEN 'tech' THEN 'Tech'
		WHEN 'documents' THEN 'Documents & money'
		WHEN 'health' THEN 'Health'
		WHEN 'gear' THEN 'Gear'
		ELSE 'Other'
	END,
	CASE `category`
		WHEN 'clothes' THEN 0 WHEN 'toiletries' THEN 1 WHEN 'tech' THEN 2 WHEN 'documents' THEN 3
		WHEN 'health' THEN 4 WHEN 'gear' THEN 5 ELSE 6
	END,
	strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
	strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM (SELECT DISTINCT `list_id`, CASE WHEN `category` IN ('clothes', 'toiletries', 'tech', 'documents', 'health', 'gear') THEN `category` ELSE 'other' END AS `category` FROM `packing_items`);
--> statement-breakpoint
UPDATE `packing_items` SET `category_id` = (
	SELECT c.`id` FROM `packing_categories` c
	WHERE c.`list_id` = `packing_items`.`list_id`
	AND c.`name` = CASE `packing_items`.`category`
		WHEN 'clothes' THEN 'Clothes'
		WHEN 'toiletries' THEN 'Toiletries'
		WHEN 'tech' THEN 'Tech'
		WHEN 'documents' THEN 'Documents & money'
		WHEN 'health' THEN 'Health'
		WHEN 'gear' THEN 'Gear'
		ELSE 'Other'
	END
);
