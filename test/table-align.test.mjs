import assert from "node:assert/strict";
import { test } from "node:test";
import { applyFixes } from "markdownlint";
import { lint } from "markdownlint/sync";
import tableAlign from "../table-align.mjs";

const lintText = (text, config = { default: false, "table-align": true }) =>
  lint({ strings: { doc: text }, customRules: [tableAlign], config }).doc;

const fix = (text) => applyFixes(text, lintText(text));

const md060Aligned = (text) =>
  lint({
    strings: { doc: text },
    config: { default: false, MD060: { style: "aligned" } },
  }).doc;

const assertFixed = (input, expected) => {
  const fixed = fix(input);
  assert.equal(fixed, expected);
  assert.deepEqual(lintText(fixed), [], "fixed output still has table-align errors");
  assert.deepEqual(md060Aligned(fixed), [], "fixed output fails MD060 aligned");
};

test("aligns a simple table", () => {
  assertFixed(
    "|name | item|\n|-----|-----|\n|MGSV|2 |\n",
    "| name | item |\n| ---- | ---- |\n| MGSV | 2    |\n",
  );
});

test("reports one fixable error per unaligned row", () => {
  const errors = lintText("|a|b|\n|-|-|\n|1|2|\n");
  assert.deepEqual(
    errors.map((error) => error.lineNumber),
    [1, 2, 3],
  );
  for (const error of errors) {
    assert.deepEqual(error.ruleNames, ["table-align"]);
    assert.ok(error.fixInfo, "error should have fixInfo");
  }
});

test("leaves an aligned table alone", () => {
  const text = "| ok  | ok  |\n| --- | --- |\n| 1   | 2   |\n";
  assert.deepEqual(lintText(text), []);
});

test("keeps alignment markers and pads cells to match", () => {
  assertFixed(
    "| a | b|c |\n|:-|-:|:-:|\n| long cell | x | yy |\n",
    [
      "| a         |   b |  c  |",
      "| :-------- | --: | :-: |",
      "| long cell |   x | yy  |",
      "",
    ].join("\n"),
  );
});

test("handles tables in blockquotes", () => {
  assertFixed(
    "> |a|b|\n> |-|-|\n> |1|22|\n",
    "> | a   | b   |\n> | --- | --- |\n> | 1   | 22  |\n",
  );
});

test("handles tables in list items", () => {
  assertFixed(
    "- item\n\n  |a|b|\n  |-|-|\n  |1|2|\n",
    "- item\n\n  | a   | b   |\n  | --- | --- |\n  | 1   | 2   |\n",
  );
});

test("does not split on escaped pipes, even in code spans", () => {
  assertFixed(
    "|a|b|\n|-|-|\n|`x \\| y`|z|\n",
    "| a        | b   |\n| -------- | --- |\n| `x \\| y` | z   |\n",
  );
});

test("counts wide characters as two columns", () => {
  assertFixed(
    "|a|b|\n|-|-|\n|中文|x|\n",
    "| a    | b   |\n| ---- | --- |\n| 中文 | x   |\n",
  );
});

test("ignores tables inside code blocks", () => {
  const text = "```md\n|not|a|table|\n|-|-|-|\n```\n";
  assert.deepEqual(lintText(text), []);
});

test("keeps extra cells without widening the table", () => {
  assert.equal(
    fix("|x|y|\n|-|-|\n|1|2|3|\n"),
    "| x   | y   |\n| --- | --- |\n| 1   | 2   | 3 |\n",
  );
});

test("fills in missing cells", () => {
  assertFixed(
    "|x|y|\n|-|-|\n|1|\n",
    "| x   | y   |\n| --- | --- |\n| 1   |     |\n",
  );
});
