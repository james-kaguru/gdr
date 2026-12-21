import { Euler, Matrix4, type Quaternion } from "@math.gl/core/matrix";

/**
 * Euler-angle view over a node's quaternion. Assigning x/y/z (radians)
 * fires onChange so the owning node can resync its quaternion.
 *
 * Order is XYZ (q = qx * qy * qz), the same as three.js's default.
 */
export class Rotation {
	private euler = new Euler(0, 0, 0, "xyz");
	private rotationMatrix = new Matrix4();
	private onChange: () => void;

	constructor(onChange: () => void) {
		this.onChange = onChange;
	}

	get x() {
		return this.euler.x;
	}
	set x(value: number) {
		this.euler.x = value;
		this.onChange();
	}

	get y() {
		return this.euler.y;
	}
	set y(value: number) {
		this.euler.y = value;
		this.onChange();
	}

	get z() {
		return this.euler.z;
	}
	set z(value: number) {
		this.euler.z = value;
		this.onChange();
	}

	set(x: number, y: number, z: number) {
		this.euler.set(x, y, z, "xyz");
		this.onChange();
	}

	toQuaternion(dst: Quaternion) {
		return dst
			.identity()
			.rotateX(this.euler.x)
			.rotateY(this.euler.y)
			.rotateZ(this.euler.z);
	}

	// quaternion -> euler, without firing onChange (avoids a sync loop)
	setFromQuaternion(quaternion: Quaternion) {
		this.rotationMatrix.fromQuaternion(quaternion);
		this.euler.fromRotationMatrix(this.rotationMatrix, "xyz");
	}
}
