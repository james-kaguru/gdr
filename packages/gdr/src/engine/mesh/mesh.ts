import type { Geometry } from "../../gdr";
import { Node3D } from "../node";

export class Mesh extends Node3D {
	geometry: Geometry;

	constructor(geometry: Geometry) {
		super();

		this.geometry = geometry;
	}
}
