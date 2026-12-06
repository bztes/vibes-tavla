ALTER TABLE `user` ADD `pin_hash` text;--> statement-breakpoint
-- there was one PIN for everyone: every user keeps it until they change their own
UPDATE `user` SET `pin_hash` = (SELECT json_extract(`value`, '$') FROM `setting` WHERE `key` = 'pinHash');--> statement-breakpoint
DELETE FROM `setting` WHERE `key` = 'pinHash';
