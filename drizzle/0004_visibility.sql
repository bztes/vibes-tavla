CREATE TABLE `user_device_connection` (
	`user_id` text NOT NULL,
	`device_id` text NOT NULL,
	`connection_id` text NOT NULL,
	PRIMARY KEY(`user_id`, `device_id`, `connection_id`),
	FOREIGN KEY (`connection_id`) REFERENCES `connection`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`,`device_id`) REFERENCES `user_device`(`user_id`,`device_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `user_device_connection_connection` ON `user_device_connection` (`connection_id`);--> statement-breakpoint
-- connections were shown everywhere before: they stay so where they are in use
INSERT INTO `user_device_connection` (`user_id`, `device_id`, `connection_id`)
SELECT `user_device`.`user_id`, `user_device`.`device_id`, `connection`.`id` FROM `user_device`, `connection`;
