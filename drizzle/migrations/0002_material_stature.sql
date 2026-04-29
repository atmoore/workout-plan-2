CREATE TABLE "exercise_library" (
	"id" serial PRIMARY KEY NOT NULL,
	"external_id" varchar(100) NOT NULL,
	"name" text NOT NULL,
	"force" varchar(20),
	"level" varchar(20),
	"mechanic" varchar(20),
	"equipment" varchar(30),
	"category" varchar(30),
	"primary_muscles" jsonb DEFAULT '[]'::jsonb,
	"secondary_muscles" jsonb DEFAULT '[]'::jsonb,
	"instructions" jsonb DEFAULT '[]'::jsonb,
	"images" jsonb DEFAULT '[]'::jsonb,
	CONSTRAINT "exercise_library_external_id_unique" UNIQUE("external_id")
);
