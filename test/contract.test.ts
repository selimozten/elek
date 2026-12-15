import { expect, it } from "bun:test";
import { REVIEW_RESPONSE } from "../src/review/contract";
import { prepareReview } from "../src/review/findings";

it("accepts the response schema shown in the prompt", () => {
  const example = REVIEW_RESPONSE.find(line => line.startsWith("Example: "))!;
  const result = prepareReview(example.slice("Example: ".length), "success");
  expect(result.usable).toBe(true);
  expect(result.inline[0]).toMatchObject({ line: 14, startLine: 12 });
  expect(result.body).toContain(result.inline[0].body);
});
