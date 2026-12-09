-- Trust & safety: verification profiles, insurance on file, load milestones,
-- reviews, disputes/reports and relay messages.
-- Additive only: creates new tables. No existing table, column or row is changed.
CREATE TABLE `verificationProfiles` (
  `id` serial AUTO_INCREMENT NOT NULL,
  `userId` bigint unsigned NOT NULL,
  `partyType` enum('carrier','broker') NOT NULL,
  `country` enum('US','CA') NOT NULL DEFAULT 'US',
  `legalName` varchar(200),
  `dotNumber` varchar(12),
  `mcNumber` varchar(12),
  `nscNumber` varchar(40),
  `nscJurisdiction` varchar(4),
  `cvorNumber` varchar(20),
  `businessNumber` varchar(40),
  `operatingSince` int,
  `fmcsaLegalName` varchar(200),
  `fmcsaDbaName` varchar(200),
  `fmcsaEntityType` varchar(80),
  `fmcsaUsdotStatus` varchar(80),
  `fmcsaAuthorityStatus` varchar(160),
  `fmcsaSafetyRating` varchar(80),
  `fmcsaPowerUnits` int,
  `fmcsaDrivers` int,
  `fmcsaPhone` varchar(40),
  `fmcsaAddress` varchar(300),
  `fmcsaOutOfServiceDate` varchar(40),
  `fmcsaCheckedAt` timestamp NULL,
  `status` enum('draft','pending','verified','rejected') NOT NULL DEFAULT 'draft',
  `adminNote` text,
  `reviewedAt` timestamp NULL,
  `reviewedByUserId` bigint unsigned,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `verificationProfiles_id` PRIMARY KEY(`id`),
  CONSTRAINT `verificationProfiles_userId_unique` UNIQUE(`userId`)
);
--> statement-breakpoint
ALTER TABLE `verificationProfiles` ADD CONSTRAINT `verificationProfiles_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `verification_profiles_status_idx` ON `verificationProfiles` (`status`);
--> statement-breakpoint
CREATE INDEX `verification_profiles_dot_idx` ON `verificationProfiles` (`dotNumber`);
--> statement-breakpoint
CREATE INDEX `verification_profiles_mc_idx` ON `verificationProfiles` (`mcNumber`);
--> statement-breakpoint
CREATE TABLE `insuranceDocuments` (
  `id` serial AUTO_INCREMENT NOT NULL,
  `userId` bigint unsigned NOT NULL,
  `kind` enum('auto_liability','cargo','general_liability','contingent_cargo','surety_bond','other') NOT NULL,
  `insurer` varchar(160) NOT NULL,
  `policyNumber` varchar(80),
  `coverageCents` bigint,
  `expiresAt` timestamp NOT NULL,
  `fileName` varchar(200) NOT NULL,
  `mimeType` varchar(80) NOT NULL,
  `fileSize` int NOT NULL,
  `fileData` longtext NOT NULL,
  `status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `adminNote` text,
  `reviewedAt` timestamp NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `insuranceDocuments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `insuranceDocuments` ADD CONSTRAINT `insuranceDocuments_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `insurance_documents_user_idx` ON `insuranceDocuments` (`userId`);
--> statement-breakpoint
CREATE INDEX `insurance_documents_status_idx` ON `insuranceDocuments` (`status`);
--> statement-breakpoint
CREATE TABLE `loadMilestones` (
  `id` serial AUTO_INCREMENT NOT NULL,
  `loadId` bigint unsigned NOT NULL,
  `kind` enum('milestone','check_call') NOT NULL DEFAULT 'milestone',
  `status` enum('booked','picked_up','in_transit','delivered','pod_uploaded','payment_received'),
  `city` varchar(120),
  `region` varchar(40),
  `note` varchar(500),
  `fileName` varchar(200),
  `mimeType` varchar(80),
  `fileData` longtext,
  `createdByUserId` bigint unsigned,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `loadMilestones_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `loadMilestones` ADD CONSTRAINT `loadMilestones_loadId_loads_id_fk` FOREIGN KEY (`loadId`) REFERENCES `loads`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `loadMilestones` ADD CONSTRAINT `loadMilestones_createdByUserId_users_id_fk` FOREIGN KEY (`createdByUserId`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `load_milestones_load_idx` ON `loadMilestones` (`loadId`,`createdAt`);
--> statement-breakpoint
CREATE TABLE `loadReviews` (
  `id` serial AUTO_INCREMENT NOT NULL,
  `loadId` bigint unsigned NOT NULL,
  `reviewerUserId` bigint unsigned NOT NULL,
  `revieweeUserId` bigint unsigned NOT NULL,
  `reviewerRole` enum('carrier','broker') NOT NULL,
  `rating` int NOT NULL,
  `onTime` int,
  `communication` int,
  `paymentOrCare` int,
  `comment` varchar(1000),
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `loadReviews_id` PRIMARY KEY(`id`),
  CONSTRAINT `load_reviews_load_reviewer_unique` UNIQUE(`loadId`,`reviewerUserId`)
);
--> statement-breakpoint
ALTER TABLE `loadReviews` ADD CONSTRAINT `loadReviews_loadId_loads_id_fk` FOREIGN KEY (`loadId`) REFERENCES `loads`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `loadReviews` ADD CONSTRAINT `loadReviews_reviewerUserId_users_id_fk` FOREIGN KEY (`reviewerUserId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `loadReviews` ADD CONSTRAINT `loadReviews_revieweeUserId_users_id_fk` FOREIGN KEY (`revieweeUserId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `load_reviews_reviewee_idx` ON `loadReviews` (`revieweeUserId`);
--> statement-breakpoint
CREATE TABLE `disputes` (
  `id` serial AUTO_INCREMENT NOT NULL,
  `kind` enum('dispute','report') NOT NULL DEFAULT 'dispute',
  `loadId` bigint unsigned,
  `openedByUserId` bigint unsigned NOT NULL,
  `againstUserId` bigint unsigned,
  `reason` enum('non_payment','late_payment','rate_dispute','cargo_damage','late_delivery','no_show','double_brokering','fraud','other') NOT NULL,
  `description` text NOT NULL,
  `status` enum('open','under_review','resolved') NOT NULL DEFAULT 'open',
  `resolution` text,
  `resolvedAt` timestamp NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `disputes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `disputes` ADD CONSTRAINT `disputes_loadId_loads_id_fk` FOREIGN KEY (`loadId`) REFERENCES `loads`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `disputes` ADD CONSTRAINT `disputes_openedByUserId_users_id_fk` FOREIGN KEY (`openedByUserId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `disputes` ADD CONSTRAINT `disputes_againstUserId_users_id_fk` FOREIGN KEY (`againstUserId`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `disputes_load_idx` ON `disputes` (`loadId`);
--> statement-breakpoint
CREATE INDEX `disputes_status_idx` ON `disputes` (`status`);
--> statement-breakpoint
CREATE TABLE `disputeMessages` (
  `id` serial AUTO_INCREMENT NOT NULL,
  `disputeId` bigint unsigned NOT NULL,
  `authorUserId` bigint unsigned,
  `fromAdmin` boolean NOT NULL DEFAULT false,
  `body` text NOT NULL,
  `fileName` varchar(200),
  `mimeType` varchar(80),
  `fileData` longtext,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `disputeMessages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `disputeMessages` ADD CONSTRAINT `disputeMessages_disputeId_disputes_id_fk` FOREIGN KEY (`disputeId`) REFERENCES `disputes`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `disputeMessages` ADD CONSTRAINT `disputeMessages_authorUserId_users_id_fk` FOREIGN KEY (`authorUserId`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `dispute_messages_dispute_idx` ON `disputeMessages` (`disputeId`,`createdAt`);
--> statement-breakpoint
CREATE TABLE `loadMessages` (
  `id` serial AUTO_INCREMENT NOT NULL,
  `loadId` bigint unsigned NOT NULL,
  `authorUserId` bigint unsigned,
  `body` text NOT NULL,
  `flagged` boolean NOT NULL DEFAULT false,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `loadMessages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `loadMessages` ADD CONSTRAINT `loadMessages_loadId_loads_id_fk` FOREIGN KEY (`loadId`) REFERENCES `loads`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `loadMessages` ADD CONSTRAINT `loadMessages_authorUserId_users_id_fk` FOREIGN KEY (`authorUserId`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `load_messages_load_idx` ON `loadMessages` (`loadId`,`createdAt`);
