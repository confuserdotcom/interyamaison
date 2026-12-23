import { expect, test } from "vitest";
import { BUSINESS } from "./business";
import { type FactsRow, rowToBusiness } from "./businessFacts";

const row: FactsRow = {
  id: 1, name: "Interya", email: "contact.interya@gmail.com", whatsapp: "212713520615",
  phones: ["+212713520615", "+212620855555"], city: "Oujda", street: "Bd Mbarek Bekkay", plus_code: "8C6WM3J8+3CM",
  lat: 34.6802, lng: -1.9339,
  week: { sat: [["10:30", "13:00"], ["16:00", "20:00"]], sun: [["10:30", "13:00"], ["16:00", "20:00"]], mon: [["10:30", "13:00"], ["16:00", "20:00"]], tue: [["10:30", "13:00"], ["16:00", "20:00"]], wed: [["10:30", "13:00"], ["16:00", "20:00"]], thu: [["10:30", "13:00"], ["16:00", "20:00"]], fri: [] },
  maps_url: "https://www.google.com/maps/search/?api=1&query=8C6WM3J8%2B3CM",
  hero_film: null, facebook: "https://www.facebook.com/profile.php?id=100079946632211", instagram: "https://www.instagram.com/interya.ma/", tiktok: "https://www.tiktok.com/@interya.ma",
  version: 1, updated_at: "2026-11-18T00:00:00Z", updated_by: null,
};

test("the seeded row gives back exactly what the site shows today", () => {
  expect(rowToBusiness(row)).toEqual(BUSINESS);
});

test("a broken week falls back to the built-in hours", () => {
  const b = rowToBusiness({ ...row, week: { sat: "nope" } });
  expect(b.hours).toEqual(BUSINESS.hours);
  expect(b.openingHours).toEqual(BUSINESS.openingHours);
});
