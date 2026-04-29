CREATE TABLE "user_api_keys" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"provider" varchar(30) DEFAULT 'anthropic' NOT NULL,
	"encrypted_key" text NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"last_used_at" timestamp,
	CONSTRAINT "user_api_keys_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
ALTER TABLE "exercise_maxes" ADD COLUMN "user_id" varchar(64);--> statement-breakpoint
ALTER TABLE "exercise_prescriptions" ADD COLUMN "user_id" varchar(64);--> statement-breakpoint
ALTER TABLE "user_profile" ADD COLUMN "user_id" varchar(64);--> statement-breakpoint
ALTER TABLE "workout_sessions" ADD COLUMN "user_id" varchar(64);--> statement-breakpoint
ALTER TABLE "user_profile" ADD CONSTRAINT "user_profile_user_id_unique" UNIQUE("user_id");