/**
 * Decision P3: an AI-generated picture is only shown where it can carry its label (`ProductImage`,
 * `ProductCard`, `OfferCard`). Every other picture slot takes this id: the personal photo, or nothing
 * (the category illustration).
 */
export function personalImageId(
  item: { imageId?: string; imageGenerated?: boolean } | undefined,
): string | undefined {
  return item?.imageGenerated ? undefined : item?.imageId;
}
