import { array, scalars, vectors } from "./aligned-array";
import { indexArr } from "./index-array";
import { vertexAttributes } from "./vertex-array";

export const gpu = {
	indexArr,
	array,
	...vertexAttributes,
	...scalars,
	...vectors,
};
