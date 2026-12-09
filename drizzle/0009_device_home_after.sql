ALTER TABLE `user_device` ADD `home_after` integer DEFAULT 3600 NOT NULL;--> statement-breakpoint
UPDATE `user_device` SET `screen_off_after` = 300 WHERE `screen_off_after` = 60;