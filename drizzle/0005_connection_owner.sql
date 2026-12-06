ALTER TABLE `connection` ADD `owner_id` text REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null;--> statement-breakpoint
-- connections from before were added by an admin: the first one owns them
UPDATE `connection` SET `owner_id` = (SELECT `id` FROM `user` WHERE `role` = 'admin' ORDER BY `created_at` LIMIT 1);
