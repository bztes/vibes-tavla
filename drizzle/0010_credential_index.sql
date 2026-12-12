DROP INDEX `credential_user_type`;--> statement-breakpoint
CREATE INDEX `credential_user_type_idx` ON `credential` (`user_id`,`type`);