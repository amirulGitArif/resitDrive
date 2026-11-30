/** Drive folder names where they differ from the in-app category name. */
const OVERRIDES: Record<string, string> = {
  sports: 'Sports', // category is "Sports & Exercise"; folder is "Sports"
};

/** Drive-safe folder name for a category. */
export function driveFolderNameForCategory(categoryId: string, categoryName: string): string {
  const raw = OVERRIDES[categoryId] ?? categoryName;
  return raw.replace(/[\\/]/g, '-').trim() || categoryId;
}
