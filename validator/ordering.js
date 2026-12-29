// Provides locale-independent ordering shared by every validator module.
// Not responsible for parsing, validation rules or snapshot shape.
// Imported wherever diagnostic or release ordering must match ordinal code-unit order.
export function compareOrdinal(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
