import { faker } from "@faker-js/faker/locale/en";
import { type MsdfColor, type MsdfFont, MsdfText } from "gdr";

const COLUMNS = 10;
// In world units: at zoom 1 that is CSS pixels.
const FONT_SIZE = 16;
const COLUMN_WIDTH = 230;
const ROW_HEIGHT = 24;

const COLORS: MsdfColor[] = [
	[1, 1, 1, 1],
	[1, 0.45, 0.4, 1],
	[1, 0.8, 0.3, 1],
	[0.4, 0.9, 0.6, 1],
	[0.4, 0.7, 1, 1],
];

// A wall of random names, centered on the origin.
export function createTexts(font: MsdfFont, count: number) {
	// The same names on every load.
	faker.seed(1);

	const rows = Math.ceil(count / COLUMNS);

	return Array.from({ length: count }, (_, i) => {
		const text = new MsdfText(font, faker.person.fullName(), {
			centered: true,
			fontSize: FONT_SIZE,
			color: faker.helpers.arrayElement(COLORS),
		});

		const column = i % COLUMNS;
		const row = Math.floor(i / COLUMNS);

		text.position.x = (column - (COLUMNS - 1) / 2) * COLUMN_WIDTH;
		text.position.y = ((rows - 1) / 2 - row) * ROW_HEIGHT;

		return text;
	});
}
