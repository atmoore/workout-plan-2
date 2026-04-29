CREATE TABLE "exercise_prescriptions" (
	"id" serial PRIMARY KEY NOT NULL,
	"program_id" integer NOT NULL,
	"week_number" integer NOT NULL,
	"day_number" integer NOT NULL,
	"exercise_name" text NOT NULL,
	"prescribed_weight" numeric(7, 2),
	"prescribed_reps" varchar(30),
	"prescribed_sets" integer,
	"prescribed_rpe" varchar(20),
	"source" varchar(20) DEFAULT 'ai',
	"reason" text,
	"created_from_session_id" integer,
	"created_at" timestamp DEFAULT now(),
	"active" boolean DEFAULT true
);
--> statement-breakpoint
ALTER TABLE "workout_sessions" ADD COLUMN "readiness" varchar(10);--> statement-breakpoint
ALTER TABLE "exercise_prescriptions" ADD CONSTRAINT "exercise_prescriptions_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exercise_prescriptions" ADD CONSTRAINT "exercise_prescriptions_created_from_session_id_workout_sessions_id_fk" FOREIGN KEY ("created_from_session_id") REFERENCES "public"."workout_sessions"("id") ON DELETE no action ON UPDATE no action;