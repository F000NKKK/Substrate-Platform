import { expect, it } from "vitest";
import { completionPaneLocation } from "./completionPlacement";

it("keeps the card level with the list when there is room on the side", () => {
  const list = { left: 30, right: 250, top: 100, bottom: 200 };
  const space = { left: 0, right: 1100, top: 0, bottom: 700 };
  expect(completionPaneLocation(list, space, false)).toEqual({ left: 226, top: 0, width: 780, height: 594 });
});

it("uses the available left side at the right edge, even in a left-to-right editor", () => {
  const list = { left: 700, right: 930, top: 120, bottom: 240 };
  const space = { left: 0, right: 960, top: 0, bottom: 700 };
  expect(completionPaneLocation(list, space, false)).toEqual({ left: -700, top: 0, width: 694, height: 574 });
});

it("stacks completely above a narrow list close to the lower edge", () => {
  const list = { left: 50, right: 280, top: 300, bottom: 379 };
  const space = { left: 0, right: 480, top: 0, bottom: 400 };
  expect(completionPaneLocation(list, space, false)).toEqual({ left: -44, bottom: 85, width: 468, height: 294 });
});
