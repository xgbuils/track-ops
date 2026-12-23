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
    return this.#x * vector.#x + this.#y * vector.#y + this.#z * vector.#z;
  }

  cross(vector: Vector3): Vector3 {
    return new Vector3(
      this.#y * vector.#z - this.#z * vector.#y,
      this.#z * vector.#x - this.#x * vector.#z,
      this.#x * vector.#y - this.#y * vector.#x,
    );
  }

  magnitude(): number {
    return Math.hypot(this.#x, this.#y, this.#z);
  }

  add(vector: Vector3): Vector3 {
    return new Vector3(
      this.#x + vector.#x,
      this.#y + vector.#y,
      this.#z + vector.#z,
    );
  }

  toPrimitive(): { x: number; y: number; z: number } {
    return { x: this.#x, y: this.#y, z: this.#z };
  }
}
