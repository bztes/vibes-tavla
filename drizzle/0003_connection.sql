ALTER TABLE `integration` RENAME TO `connection`;
--> statement-breakpoint
ALTER TABLE `connection` RENAME COLUMN `provider` TO `integration`;
