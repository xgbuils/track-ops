export const isFirstQuadrant = <T extends number>(a: T, b: T) => {
  if (a >= 0) {
    return b >= 0;
  }
  return false;
}
