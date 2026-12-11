export class Vector3 {
  #x: number;
  #y: number;
  #z: number;

  constructor(
    x: number,
    y: number,
    z: number,
  ) {
    this.#x = x;
    this.#y = y;
    this.#z = z;
  }

  dot(vector: Vector3): number {
    const first = this.toPrimitive();
    const second = vector.toPrimitive();
    return first.x * second.x + first.y * second.y + first.z * second.z;
  }

  cross(vector: Vector3): Vector3 {
    const first = this.toPrimitive();
    const second = vector.toPrimitive();
    return new Vector3(
      first.y * second.z - first.z * second.y,
      first.z * second.x - first.x * second.z,
      first.x * second.y - first.y * second.x,
    );
  }

  magnitude(): number {
    return Math.hypot(this.#x, this.#y, this.#z);
  }

  add(vector: Vector3): Vector3 {
    const first = this.toPrimitive();
    const second = vector.toPrimitive();
    return new Vector3(first.x + second.x, first.y + second.y, first.z + second.z);
  }

  toPrimitive(): { x: number; y: number; z: number } {
    return { x: this.#x, y: this.#y, z: this.#z };
  }
}
