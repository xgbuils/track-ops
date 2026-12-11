export class Angle {
  static toDegrees(radians: number): number {
    return radians * 180 / Math.PI;
  }

  static toRadians(degrees: number): number {
    return degrees * Math.PI / 180;
  }
}
