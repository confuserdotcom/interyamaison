import { expect, test } from "vitest";
import { parseFactsForm } from "./factsForm";

const base = () => {
  const f = new FormData();
  const set: Record<string, string> = {
    name: "Interya", email: "contact.interya@gmail.com", whatsapp: "07 13 52 06 15",
    phones: "07 13 52 06 15\n0620855555", city: "Oujda", street: "Bd Mbarek Bekkay", plus_code: "8C6WM3J8+3CM",
    lat: "34.6802", lng: "-1.9339", maps_url: "https://www.google.com/maps/search/?api=1&query=8C6WM3J8%2B3CM",
    facebook: "https://www.facebook.com/profile.php?id=100079946632211", instagram: "https://www.instagram.com/interya.ma/", tiktok: "",
    week: JSON.stringify({ sat: [["10:30", "13:00"]], sun: [], mon: [], tue: [], wed: [], thu: [], fri: [] }),
  };
  for (const [k, v] of Object.entries(set)) f.set(k, v);
  return f;
};

test("normalises phones and empties", () => {
  const r = parseFactsForm(base());
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(r.value.whatsapp).toBe("212713520615");
  expect(r.value.phones).toEqual(["+212713520615", "+212620855555"]);
  expect(r.value.tiktok).toBeNull();
  expect(r.value.lat).toBe(34.6802);
});

test("refuses bad input with a message per field", () => {
  const f = base();
  f.set("email", "not-an-email"); f.set("phones", "12"); f.set("instagram", "http://insecure.example");
  f.set("week", JSON.stringify({ sat: [["20:00", "10:00"]] })); f.set("city", " ");
  const r = parseFactsForm(f);
  expect(r.ok).toBe(false);
  if (r.ok) return;
  expect(Object.keys(r.errors).sort()).toEqual(["city", "email", "instagram", "phones", "week"]);
});

test("keeps what was typed, so a refused form comes back as it was", async () => {
  const { formValues } = await import("./factsForm");
  const f = base();
  f.set("email", "  pas-un-email ");
  expect(formValues(f).email).toBe("  pas-un-email ");
  expect(formValues(f).week).toContain("10:30");
});

test("lower-cases the e-mail and caps lengths", () => {
  const f = base();
  f.set("email", "Contact.Interya@Gmail.com");
  const r = parseFactsForm(f);
  expect(r.ok && r.value.email).toBe("contact.interya@gmail.com");
  f.set("street", "x".repeat(161));
  const r2 = parseFactsForm(f);
  expect(!r2.ok && r2.errors.street).toBeTruthy();
});

test("an empty spot is read from the Google Maps link (CON-172)", () => {
  const f = base();
  f.set("lat", ""); f.set("lng", "");
  f.set("maps_url", "https://www.google.com/maps/place/Interya/@34.69,-1.95,15z/data=!3m5!8m2!3d34.6811!4d-1.9322");
  const r = parseFactsForm(f);
  expect(r.ok && [r.value.lat, r.value.lng]).toEqual([34.6811, -1.9322]);
});

test("a spot typed by hand under Avancé is kept", () => {
  const f = base();
  f.set("maps_url", "https://www.google.com/maps/@30,-5,15z");
  const r = parseFactsForm(f);
  expect(r.ok && [r.value.lat, r.value.lng]).toEqual([34.6802, -1.9339]);
});
