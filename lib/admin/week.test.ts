import { describe, expect, test } from "vitest";
import { BUSINESS } from "@/lib/business";
import { type Week, describeWeek, openingHours, validWeek } from "./week";

const split: [string, string][] = [["10:30", "13:00"], ["16:00", "20:00"]];
const today: Week = { sat: split, sun: split, mon: split, tue: split, wed: split, thu: split, fri: [] };

describe("the atelier's real week", () => {
  test("French lines match the site today", () => expect(describeWeek(today, "fr")).toEqual(BUSINESS.hours.fr));
  test("English lines match the site today", () => expect(describeWeek(today, "en")).toEqual(BUSINESS.hours.en));
  test("schema.org hours match the site today", () => expect(openingHours(today)).toEqual(BUSINESS.openingHours));
});

test("single days and gaps", () => {
  const w: Week = { sat: [["09:00", "18:00"]], sun: [], mon: [["09:00", "18:00"]], tue: [["09:00", "18:00"]], wed: [], thu: [], fri: [] };
  expect(describeWeek(w, "fr")).toEqual(["Samedi : 9h – 18h", "Dimanche : fermé", "Lundi – mardi : 9h – 18h", "Mercredi – vendredi : fermé"]);
  expect(describeWeek(w, "en")).toEqual(["Saturday: 09:00 – 18:00", "Sunday: closed", "Monday – Tuesday: 09:00 – 18:00", "Wednesday – Friday: closed"]);
});

test("validWeek", () => {
  expect(validWeek(today)).toBe(true);
  expect(validWeek({ ...today, fri: [["20:00", "10:00"]] })).toBe(false); // closes before it opens
  expect(validWeek({ ...today, fri: [["9:00", "10:00"]] })).toBe(false);  // HH:MM only
  expect(validWeek({ ...today, mon: [["10:00", "13:00"], ["12:00", "15:00"]] })).toBe(false); // overlap
  expect(validWeek({ sat: [] })).toBe(false);
});
