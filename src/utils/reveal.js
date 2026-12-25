// Ref callback: scrolls a newly shown result into view, since it can land below the
// fold on phones. Kept at module level so React only calls it on mount and unmount.
export function reveal(element) {
  element?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
