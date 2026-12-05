CREATE TABLE `auth_sessions` (
	`tokenHash` varchar(64) NOT NULL,
	`userId` bigint unsigned NOT NULL,
	`expiresAt` timestamp NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `auth_sessions_tokenHash` PRIMARY KEY(`tokenHash`)
);
--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`loadId` bigint unsigned NOT NULL,
	`carrierUserId` bigint unsigned NOT NULL,
	`status` enum('confirmed','cancelled') NOT NULL DEFAULT 'confirmed',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `bookings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `launch_signups` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`email` varchar(320) NOT NULL,
	`company` varchar(160),
	`accountType` enum('carrier','broker','fleet') NOT NULL,
	`plan` varchar(60) NOT NULL,
	`currency` enum('USD','CAD') NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `launch_signups_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `loads` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`reference` varchar(32) NOT NULL,
	`postedByUserId` bigint unsigned,
	`originCity` varchar(100) NOT NULL,
	`originRegion` varchar(40) NOT NULL,
	`originCountry` enum('US','CA') NOT NULL,
	`destinationCity` varchar(100) NOT NULL,
	`destinationRegion` varchar(40) NOT NULL,
	`destinationCountry` enum('US','CA') NOT NULL,
	`equipment` enum('Dry Van','Reefer','Flatbed','Step Deck','Power Only','Box Truck') NOT NULL,
	`loadType` enum('Full','Partial') NOT NULL DEFAULT 'Full',
	`weightLbs` int NOT NULL,
	`rateCents` int NOT NULL,
	`currency` enum('USD','CAD') NOT NULL,
	`distanceMiles` int NOT NULL,
	`deadheadMiles` int NOT NULL DEFAULT 0,
	`pickupAt` timestamp NOT NULL,
	`deliveryAt` timestamp NOT NULL,
	`commodity` varchar(160) NOT NULL,
	`brokerCompany` varchar(160) NOT NULL,
	`brokerVerified` boolean NOT NULL DEFAULT false,
	`brokerCreditScore` int,
	`brokerDaysToPay` int,
	`quickPay` boolean NOT NULL DEFAULT false,
	`borderRequirement` varchar(160),
	`requirements` text,
	`status` enum('open','booked','closed') NOT NULL DEFAULT 'open',
	`isSample` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `loads_id` PRIMARY KEY(`id`),
	CONSTRAINT `loads_reference_unique` UNIQUE(`reference`)
);
--> statement-breakpoint
CREATE TABLE `local_accounts` (
	`userId` bigint unsigned NOT NULL,
	`email` varchar(320) NOT NULL,
	`passwordHash` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `local_accounts_userId_unique` UNIQUE(`userId`),
	CONSTRAINT `local_accounts_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `saved_searches` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`userId` bigint unsigned NOT NULL,
	`name` varchar(120) NOT NULL,
	`origin` varchar(120),
	`destination` varchar(120),
	`equipment` varchar(40),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `saved_searches_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `subscriptions` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`userId` bigint unsigned NOT NULL,
	`plan` enum('carrier','broker') NOT NULL,
	`currency` enum('USD','CAD') NOT NULL,
	`status` varchar(40) NOT NULL,
	`stripeCustomerId` varchar(255) NOT NULL,
	`stripeSubscriptionId` varchar(255) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `subscriptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `subscriptions_userId_unique` UNIQUE(`userId`),
	CONSTRAINT `subscriptions_stripeCustomerId_unique` UNIQUE(`stripeCustomerId`),
	CONSTRAINT `subscriptions_stripeSubscriptionId_unique` UNIQUE(`stripeSubscriptionId`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`unionId` varchar(255) NOT NULL,
	`name` varchar(255),
	`email` varchar(320),
	`avatar` text,
	`role` enum('user','admin') NOT NULL DEFAULT 'user',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	`lastSignInAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_unionId_unique` UNIQUE(`unionId`)
);
--> statement-breakpoint
CREATE INDEX `auth_sessions_user_idx` ON `auth_sessions` (`userId`);--> statement-breakpoint
CREATE INDEX `auth_sessions_expiry_idx` ON `auth_sessions` (`expiresAt`);--> statement-breakpoint
CREATE INDEX `loads_status_idx` ON `loads` (`status`);--> statement-breakpoint
CREATE INDEX `loads_origin_idx` ON `loads` (`originCity`,`originRegion`);--> statement-breakpoint
CREATE INDEX `loads_destination_idx` ON `loads` (`destinationCity`,`destinationRegion`);