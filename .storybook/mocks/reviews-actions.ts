export async function moderateProductReviewsAction() {
  return { success: "Updated", updated: 1 };
}

export async function saveProductReviewsSettingsAction() {
  return { success: "Saved" };
}

export async function deleteProductReviewPhotoAction() {
  return { success: "Photo deleted." };
}

export async function saveProductReviewCopyAction() {
  return { success: "Saved" };
}

export async function changeProductReviewLocaleAction() {
  return { success: "Language changed", translations: [] };
}

export async function translateProductReviewAction() {
  return { title: "", body: "Storybook draft translation." };
}

export type AdminReviewsActionState = {
  error?: string;
  success?: string;
  updated?: number;
};
