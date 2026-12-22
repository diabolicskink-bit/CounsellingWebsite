import assert from "node:assert/strict";
import { test } from "node:test";
import { validateArticleManifest } from "../../../src/content/articles/manifest.ts";
import { articles } from "../../../src/content/articles/articles.ts";

test("publication rejects duplicate slugs and impossible dates", () => {
  const article = articles[0];
  assert.throws(() => validateArticleManifest([article, article]), /duplicate/i);
  assert.throws(() => validateArticleManifest([{ ...article, publishedAt: "2026-02-30" }]), /date/);
});

test("published articles have content and their reference links resolve", () => {
  for (const article of articles) {
    assert.ok(article.body.trim(), article.slug);
    const anchorIds = new Set();

    for (const reference of article.references) {
      assert.ok(reference.citation.trim(), `${article.slug} has an empty reference`);
      assert.ok(URL.canParse(reference.href), `${article.slug} has an invalid reference URL`);

      if (reference.anchorId !== undefined) {
        assert.match(reference.anchorId, /^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
        assert.equal(
          anchorIds.has(reference.anchorId),
          false,
          `${article.slug} has a duplicate reference anchor`,
        );
        anchorIds.add(reference.anchorId);
      }
    }

    for (const match of article.body.matchAll(/\]\(#article-reference-([a-z0-9-]+)\)/gu)) {
      assert.equal(
        anchorIds.has(match[1]),
        true,
        `${article.slug} links to a missing reference anchor: ${match[1]}`,
      );
    }
  }
});
