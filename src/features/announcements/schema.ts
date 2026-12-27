import { z } from "zod";

export const announcementSchema = z.object({
  title: z.string().trim().min(1, "Give it a title").max(120, "Use 120 characters or fewer"),
  body: z.string().trim().min(1, "Write something").max(2000, "Use 2,000 characters or fewer"),
  audience: z.enum(["everyone", "employee", "contractor"]),
  byEmail: z.boolean(),
});
export type AnnouncementInput = z.infer<typeof announcementSchema>;
