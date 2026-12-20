import { expect, it, vi } from "vitest";
import { containRect, fitCanvasToDisplay } from "./graphics";

it("rounds fractional scale without repeatedly clearing the canvas", () => {
  const canvas = document.createElement("canvas");
  Object.defineProperties(canvas, { clientWidth: { value: 101 }, clientHeight: { value: 45 } });
  const setWidth = vi.spyOn(canvas, "width", "set");
  const setHeight = vi.spyOn(canvas, "height", "set");
  expect(fitCanvasToDisplay(canvas, 1.25)).toEqual({ width: 126, height: 56, pixelRatio: 1.25 });
  fitCanvasToDisplay(canvas, 1.25);
  expect(setWidth).toHaveBeenCalledTimes(1);
  expect(setHeight).toHaveBeenCalledTimes(1);
  expect(fitCanvasToDisplay(canvas, 2)).toEqual({ width: 202, height: 90, pixelRatio: 2 });
  expect(setWidth).toHaveBeenCalledTimes(2);
  expect(setHeight).toHaveBeenCalledTimes(2);
});

it("centers either orientation and handles an empty source", () => {
  expect(containRect(100, 100, 160, 80)).toEqual([0, 25, 100, 50]);
  expect(containRect(100, 100, 80, 160)).toEqual([25, 0, 50, 100]);
  expect(containRect(100, 100, 0, 0)).toEqual([50, 50, 0, 0]);
});
