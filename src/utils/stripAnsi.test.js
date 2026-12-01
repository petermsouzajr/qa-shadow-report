import { stripAnsi } from "./stripAnsi.js";

describe("stripAnsi", () => {
  it("should remove Playwright expect() color codes from an error message", () => {
    const raw =
      "Error: \u001b[2mexpect(\u001b[22m\u001b[31mreceived\u001b[39m\u001b[2m).\u001b[22mtoBe\u001b[2m(\u001b[22m\u001b[32mexpected\u001b[39m\u001b[2m) // Object.is equality\u001b[22m\n\nExpected: \u001b[32mfalse\u001b[39m\nReceived: \u001b[31mtrue\u001b[39m";

    expect(stripAnsi(raw)).toBe(
      "Error: expect(received).toBe(expected) // Object.is equality\n\nExpected: false\nReceived: true",
    );
  });

  it("should return a string with no escapes unchanged", () => {
    expect(stripAnsi("plain error")).toBe("plain error");
  });

  it("should return non-string values unchanged", () => {
    expect(stripAnsi(undefined)).toBeUndefined();
    expect(stripAnsi(null)).toBeNull();
  });
});
