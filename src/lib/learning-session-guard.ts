/** Lesson, tutor and vocabulary state is writable only through its dedicated endpoints. */
export function isManagedLearningSession(metaJson: string | null): boolean {
  try {
    const meta = JSON.parse(metaJson ?? "null");
    return meta?.source === "lesson" || meta?.source === "tutor" || meta?.source === "vocabulary-notebook";
  } catch { return false; }
}
