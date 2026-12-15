import { expect, test } from "vitest";
import { coordsFromMapsUrl } from "./mapsCoords";

test("the long Google Maps link from the address bar holds the spot", () => {
  expect(coordsFromMapsUrl("https://www.google.com/maps/place/Interya/@34.6802,-1.9339,17z/data=!3m1!4b1"))
    .toEqual({ lat: 34.6802, lng: -1.9339 });
  // the pin itself (!3d…!4d…) wins over the camera (@…)
  expect(coordsFromMapsUrl("https://www.google.com/maps/place/Interya/@34.69,-1.95,15z/data=!4m6!3m5!1s0x0:0x0!8m2!3d34.6802!4d-1.9339"))
    .toEqual({ lat: 34.6802, lng: -1.9339 });
  expect(coordsFromMapsUrl("https://maps.google.com/?q=34.6802,-1.9339")).toEqual({ lat: 34.6802, lng: -1.9339 });
  expect(coordsFromMapsUrl("https://www.google.com/maps/search/?api=1&query=34.6802%2C-1.9339")).toEqual({ lat: 34.6802, lng: -1.9339 });
});

test("a link without the spot in it gives nothing", () => {
  expect(coordsFromMapsUrl("https://maps.app.goo.gl/abc123")).toBeNull();
  expect(coordsFromMapsUrl("https://www.google.com/maps/search/?api=1&query=8C6WM3J8%2B3CM")).toBeNull();
  expect(coordsFromMapsUrl("")).toBeNull();
  expect(coordsFromMapsUrl("https://www.google.com/maps/@95,-1.9,17z")).toBeNull();
});
