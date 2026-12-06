-- Upgrade the live DesiLoads schema for launch access and alerts.
-- No tables are dropped or truncated. Legacy tables and columns remain in place.

ALTER TABLE `users` ADD `passwordHash` text NULL AFTER `email`;
--> statement-breakpoint
ALTER TABLE `users` ADD `company` varchar(180) NULL AFTER `name`;
--> statement-breakpoint
ALTER TABLE `users` ADD `phone` varchar(20) NULL AFTER `role`;
--> statement-breakpoint
ALTER TABLE `users` ADD `phoneVerifiedAt` timestamp NULL AFTER `phone`;
--> statement-breakpoint
ALTER TABLE `users` ADD `launchStartedAt` timestamp NULL AFTER `phoneVerifiedAt`;
--> statement-breakpoint
ALTER TABLE `users` ADD `launchEndsAt` timestamp NULL AFTER `launchStartedAt`;
--> statement-breakpoint
ALTER TABLE `users` ADD `stripeCustomerId` varchar(255) NULL AFTER `launchEndsAt`;
--> statement-breakpoint
ALTER TABLE `users` MODIFY `unionId` varchar(255) NULL;
--> statement-breakpoint
ALTER TABLE `users` MODIFY `role` enum('user','admin','carrier','broker') NOT NULL DEFAULT 'user';
--> statement-breakpoint
UPDATE `users` u
LEFT JOIN `local_accounts` la ON la.`userId` = u.`id`
SET u.`email` = COALESCE(NULLIF(TRIM(u.`email`), ''), la.`email`),
    u.`passwordHash` = la.`passwordHash`,
    u.`name` = COALESCE(NULLIF(TRIM(u.`name`), ''), 'DesiLoads User');
--> statement-breakpoint
UPDATE `users`
SET `email` = CONCAT('legacy-', `id`, '@accounts.invalid')
WHERE `email` IS NULL OR TRIM(`email`) = '';
--> statement-breakpoint
UPDATE `users` SET `passwordHash` = '' WHERE `passwordHash` IS NULL;
--> statement-breakpoint
UPDATE `users` SET `launchStartedAt` = COALESCE(`launchStartedAt`, NOW()),
    `launchEndsAt` = COALESCE(`launchEndsAt`, DATE_ADD(NOW(), INTERVAL 30 DAY));
--> statement-breakpoint
UPDATE `users` SET `role` = 'carrier';
--> statement-breakpoint
UPDATE `users` u
JOIN `launch_signups` ls ON ls.`email` = u.`email`
SET u.`role` = CASE WHEN ls.`accountType` = 'broker' THEN 'broker' ELSE 'carrier' END;
--> statement-breakpoint
UPDATE `users` u
JOIN `subscriptions` s ON s.`userId` = u.`id`
SET u.`role` = s.`plan`, u.`stripeCustomerId` = s.`stripeCustomerId`;
--> statement-breakpoint
ALTER TABLE `users` MODIFY `role` enum('carrier','broker') NOT NULL DEFAULT 'carrier';
--> statement-breakpoint
ALTER TABLE `users` MODIFY `name` varchar(255) NOT NULL;
--> statement-breakpoint
ALTER TABLE `users` MODIFY `email` varchar(320) NOT NULL;
--> statement-breakpoint
ALTER TABLE `users` MODIFY `passwordHash` text NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);
--> statement-breakpoint
CREATE INDEX `users_id_fk_idx` ON `users` (`id`);
--> statement-breakpoint
CREATE TABLE `sessions` (
  `id` bigint unsigned AUTO_INCREMENT NOT NULL,
  `userId` bigint unsigned NOT NULL,
  `tokenHash` varchar(64) NOT NULL,
  `expiresAt` timestamp NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `sessions_id` PRIMARY KEY(`id`),
  CONSTRAINT `sessions_tokenHash_unique` UNIQUE(`tokenHash`),
  CONSTRAINT `sessions_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`userId`);
--> statement-breakpoint
INSERT INTO `sessions` (`userId`, `tokenHash`, `expiresAt`, `createdAt`)
SELECT a.`userId`, a.`tokenHash`, a.`expiresAt`, a.`createdAt`
FROM `auth_sessions` a
JOIN `users` u ON u.`id` = a.`userId`;
--> statement-breakpoint
ALTER TABLE `loads` MODIFY `originCity` varchar(120) NOT NULL;
--> statement-breakpoint
ALTER TABLE `loads` MODIFY `destinationCity` varchar(120) NOT NULL;
--> statement-breakpoint
ALTER TABLE `loads` MODIFY `commodity` varchar(220) NOT NULL;
--> statement-breakpoint
ALTER TABLE `loads` MODIFY `brokerCompany` varchar(180) NOT NULL;
--> statement-breakpoint
ALTER TABLE `loads` MODIFY `borderRequirement` text NULL;
--> statement-breakpoint
ALTER TABLE `loads` MODIFY `currency` enum('USD','CAD') NOT NULL DEFAULT 'USD';
--> statement-breakpoint
CREATE INDEX `loads_id_fk_idx` ON `loads` (`id`);
--> statement-breakpoint
CREATE INDEX `loads_poster_idx` ON `loads` (`postedByUserId`);
--> statement-breakpoint
CREATE INDEX `loads_route_idx` ON `loads` (`originCity`,`destinationCity`);
--> statement-breakpoint
ALTER TABLE `loads`
ADD CONSTRAINT `loads_postedByUserId_users_id_fk`
FOREIGN KEY (`postedByUserId`) REFERENCES `users`(`id`) ON DELETE set null;
--> statement-breakpoint
ALTER TABLE `bookings` ADD `userId` bigint unsigned NULL AFTER `loadId`;
--> statement-breakpoint
UPDATE `bookings` SET `userId` = `carrierUserId`;
--> statement-breakpoint
ALTER TABLE `bookings` MODIFY `carrierUserId` bigint unsigned NULL;
--> statement-breakpoint
ALTER TABLE `bookings` MODIFY `userId` bigint unsigned NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_loadId_unique` ON `bookings` (`loadId`);
--> statement-breakpoint
CREATE INDEX `bookings_load_idx` ON `bookings` (`loadId`);
--> statement-breakpoint
CREATE INDEX `bookings_user_idx` ON `bookings` (`userId`);
--> statement-breakpoint
ALTER TABLE `bookings`
ADD CONSTRAINT `bookings_loadId_loads_id_fk` FOREIGN KEY (`loadId`) REFERENCES `loads`(`id`) ON DELETE cascade,
ADD CONSTRAINT `bookings_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade;
--> statement-breakpoint
CREATE TABLE `savedSearches` (
  `id` bigint unsigned AUTO_INCREMENT NOT NULL,
  `userId` bigint unsigned NOT NULL,
  `name` varchar(160) NOT NULL,
  `origin` varchar(120) NULL,
  `destination` varchar(120) NULL,
  `equipment` varchar(40) NULL,
  `market` enum('all','us','ca','cross-border') NOT NULL DEFAULT 'all',
  `quickPayOnly` boolean NOT NULL DEFAULT false,
  `maxDeadhead` int NOT NULL DEFAULT 250,
  `sort` enum('newest','rate','rpm','deadhead') NOT NULL DEFAULT 'newest',
  `alertsEnabled` boolean NOT NULL DEFAULT true,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `savedSearches_id` PRIMARY KEY(`id`),
  CONSTRAINT `savedSearches_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `saved_searches_user_idx` ON `savedSearches` (`userId`);
--> statement-breakpoint
INSERT INTO `savedSearches` (`id`, `userId`, `name`, `origin`, `destination`, `equipment`, `createdAt`)
SELECT `id`, `userId`, `name`, `origin`, `destination`, `equipment`, `createdAt`
FROM `saved_searches`;
--> statement-breakpoint
ALTER TABLE `subscriptions` ADD `currentPeriodEnd` timestamp NULL AFTER `status`;
--> statement-breakpoint
ALTER TABLE `subscriptions` MODIFY `status` varchar(50) NOT NULL;
--> statement-breakpoint
ALTER TABLE `subscriptions` MODIFY `currency` enum('USD','CAD') NOT NULL DEFAULT 'USD';
--> statement-breakpoint
CREATE INDEX `subscriptions_user_idx` ON `subscriptions` (`userId`);
--> statement-breakpoint
ALTER TABLE `subscriptions`
ADD CONSTRAINT `subscriptions_userId_users_id_fk`
FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade;
--> statement-breakpoint
CREATE TABLE `notificationPreferences` (
  `userId` bigint unsigned NOT NULL,
  `emailEnabled` boolean DEFAULT true NOT NULL,
  `smsEnabled` boolean DEFAULT false NOT NULL,
  `smsConsentAt` timestamp NULL,
  `smsOptedOutAt` timestamp NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `notificationPreferences_userId_pk` PRIMARY KEY(`userId`),
  CONSTRAINT `notificationPreferences_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `notificationPreferences` (`userId`, `emailEnabled`)
SELECT `id`, CASE WHEN `email` LIKE '%@accounts.invalid' THEN false ELSE true END
FROM `users`;
--> statement-breakpoint
CREATE TABLE `phoneVerifications` (
  `id` bigint unsigned AUTO_INCREMENT NOT NULL,
  `userId` bigint unsigned NOT NULL,
  `phone` varchar(20) NOT NULL,
  `codeHash` varchar(64) NOT NULL,
  `attempts` int DEFAULT 0 NOT NULL,
  `expiresAt` timestamp NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `phoneVerifications_id_pk` PRIMARY KEY(`id`),
  CONSTRAINT `phoneVerifications_userId_unique` UNIQUE(`userId`),
  CONSTRAINT `phoneVerifications_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `notifications` (
  `id` bigint unsigned AUTO_INCREMENT NOT NULL,
  `userId` bigint unsigned NOT NULL,
  `loadId` bigint unsigned NOT NULL,
  `savedSearchId` bigint unsigned NOT NULL,
  `title` varchar(200) NOT NULL,
  `body` text NOT NULL,
  `readAt` timestamp NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `notifications_id_pk` PRIMARY KEY(`id`),
  CONSTRAINT `notifications_match_unique` UNIQUE(`userId`,`savedSearchId`,`loadId`),
  CONSTRAINT `notifications_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade,
  CONSTRAINT `notifications_loadId_loads_id_fk` FOREIGN KEY (`loadId`) REFERENCES `loads`(`id`) ON DELETE cascade,
  CONSTRAINT `notifications_savedSearchId_savedSearches_id_fk` FOREIGN KEY (`savedSearchId`) REFERENCES `savedSearches`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `notifications_user_created_idx` ON `notifications` (`userId`,`createdAt`);
--> statement-breakpoint
CREATE TABLE `notificationDeliveries` (
  `id` bigint unsigned AUTO_INCREMENT NOT NULL,
  `notificationId` bigint unsigned NOT NULL,
  `channel` enum('email','sms') NOT NULL,
  `destinationMask` varchar(100) NOT NULL,
  `provider` varchar(40) NULL,
  `providerMessageId` varchar(255) NULL,
  `status` enum('queued','sent','failed','skipped') DEFAULT 'queued' NOT NULL,
  `attempts` int DEFAULT 0 NOT NULL,
  `errorMessage` varchar(500) NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `sentAt` timestamp NULL,
  CONSTRAINT `notificationDeliveries_id_pk` PRIMARY KEY(`id`),
  CONSTRAINT `notification_deliveries_channel_unique` UNIQUE(`notificationId`,`channel`),
  CONSTRAINT `notificationDeliveries_notificationId_notifications_id_fk` FOREIGN KEY (`notificationId`) REFERENCES `notifications`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `notification_deliveries_status_idx` ON `notificationDeliveries` (`status`,`createdAt`);
