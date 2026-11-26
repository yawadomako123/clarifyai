// Privacy Shield tests. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { Shield } from "../src/shield.js";
import { SAMPLES } from "../src/samples.js";

const mask = (text) => {
  const s = new Shield();
  return { s, out: s.maskPatterns(text) };
};
const leaks = (out, secrets) => secrets.filter((x) => out.includes(x));

test("masks contact details and financial numbers", () => {
  const { out } = mask(
    "Email me at jane.doe+bank@mail.co.uk or call +1 (555) 201-8890 / 020 7946 0958. " +
      "Card 4111 1111 1111 1111, IBAN GB82 WEST 1234 5698 7654 32, SSN 123-45-6789.",
  );
  assert.deepEqual(
    leaks(out, ["jane.doe+bank@mail.co.uk", "201-8890", "7946 0958", "4111", "GB82", "123-45-6789"]),
    [],
  );
});

test("masks international phone formats", () => {
  const { out } = mask("From +44 7700 900123, +233 24 123 4567, 0244-123-456 and (020) 7946 0958.");
  assert.deepEqual(leaks(out, ["7700", "900123", "123 4567", "0244", "7946"]), []);
});

test("masks IDs, account numbers and street addresses", () => {
  const { out } = mask("Member ID: XGH448812093, ref 448120937, lives at 22 Elm Street, Apt 4B.");
  assert.deepEqual(leaks(out, ["XGH448812093", "448120937", "22 Elm Street", "Apt 4B"]), []);
});

test("masks names in greetings, labelled fields and sign-offs, and every later mention", () => {
  const { out } = mask("Dear Maria Gonzalez,\nMaria Gonzalez owes nothing.\nPatient: David Chen\n\nRegards,\nJames Whitaker\nElm Property Management");
  assert.deepEqual(leaks(out, ["Maria", "Gonzalez", "David Chen", "James Whitaker"]), []);
  assert.match(out, /Elm Property Management/, "a company on the next line must not be swallowed into the name");
});

test("leaves money, dates, generic greetings and organisations alone", () => {
  const text = "Dear Customer, your bill of $1,595.00 is due 2024-03-01 at 12:30. Riverside Clinic, zip 90210.";
  const { out } = mask(text);
  assert.equal(out, text);
});

test("rejects numbers that only look like card numbers (Luhn check)", () => {
  const { out } = mask("Tracking 1234 5678 9012 3456");
  assert.match(out, /1234 5678 9012 3456|\[ACCOUNT_|\[PHONE_/);
  assert.doesNotMatch(out, /\[CARD_/);
});

test("same value gets the same placeholder", () => {
  const { out } = mask("Call 555-201-8890. Again: 555-201-8890.");
  assert.equal(out, "Call [PHONE_1]. Again: [PHONE_1].");
});

test("restore puts real values back, including in nested model output", () => {
  const { s, out } = mask("Dear Maria Gonzalez, call 555-201-8890.");
  assert.equal(s.restore(out), "Dear Maria Gonzalez, call 555-201-8890.");
  const answer = { summary: "[NAME_1] should call [PHONE_1].", list: ["Ask NAME_1", "Phone [ PHONE_1 ]"] };
  assert.deepEqual(s.restore(answer), {
    summary: "Maria Gonzalez should call 555-201-8890.",
    list: ["Ask Maria Gonzalez", "Phone 555-201-8890"],
  });
});

test("restore leaves unknown placeholders untouched", () => {
  const s = new Shield();
  assert.equal(s.restore("Hello [NAME_9]"), "Hello [NAME_9]");
});

test("entities from the on-device model are masked everywhere they appear", () => {
  const s = new Shield();
  const out = s.maskEntities("Ana Silva paid. Thanks, Ana Silva. Ana Silvanova is someone else.", [
    { text: "Ana Silva", type: "NAME" },
  ]);
  assert.equal(out, "[NAME_1] paid. Thanks, [NAME_1]. Ana Silvanova is someone else.");
});

test("every sample round-trips exactly and leaks none of its personal details", () => {
  const secrets = {
    "Rent letter": ["Maria Gonzalez", "22 Elm Street", "555-201-8890", "j.whitaker@elmprops.com", "James Whitaker"],
    "Medical bill": ["David Chen", "XGH448812093"],
    "School note (Spanish)": ["Lucía Fernández"],
    "Package text": ["448120937"],
  };
  for (const sample of SAMPLES) {
    const { s, out } = mask(sample.text);
    assert.equal(s.restore(out), sample.text, `${sample.label} must restore exactly`);
    assert.deepEqual(leaks(out, secrets[sample.label] || []), [], `${sample.label} leaked`);
  }
});
