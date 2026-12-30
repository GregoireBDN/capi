-- #1715: a tester sends a question the assistant answered beside the point.
-- A fourth kind, its question in words alone: never a picture, which could
-- show the answer's figures. Existing rows are of the three other kinds:
-- none changes.
ALTER TABLE "tester_feedback" DROP CONSTRAINT "tester_feedback_kind_known";--> statement-breakpoint
ALTER TABLE "tester_feedback" ADD CONSTRAINT "tester_feedback_answer_in_words" CHECK ("tester_feedback"."kind" <> 'answer' or ("tester_feedback"."text" is not null and "tester_feedback"."picture" is null));--> statement-breakpoint
ALTER TABLE "tester_feedback" ADD CONSTRAINT "tester_feedback_kind_known" CHECK ("tester_feedback"."kind" in ('bug', 'lost', 'idea', 'answer'));
