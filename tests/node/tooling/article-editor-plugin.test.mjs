import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { parseArticleMarkdown, serializeArticleMarkdown } from "../../../src/dev/article-editor/articleEditorMarkdown.ts";
import {
  renderArticleTemplateSource,
  updateArticleTemplateContent,
} from "../../../scripts/dev/articleEditorPlugin.ts";
import { articles } from "../../../src/content/articles/articles.ts";

test("editing preserves the Markdown of published articles", () => {
  for (const { slug, body } of articles) {
    assert.equal(serializeArticleMarkdown(parseArticleMarkdown(body)), body, slug);
  }
});

const articleContent = {
  body: "A backslash: \\\n\nA template marker: ${value}\n\nA backtick: `",
  references: [
    {
      anchorId: "author-2024",
      citation: "Author, A. (2024). A `source` with ${Markdown} and a backslash \\.",
      href: "https://doi.org/10.1000/example",
    },
  ],
};

test("the editor rejects empty articles and invalid references", () => {
  const { slug } = articles[0];
  const [reference] = articleContent.references;
  assert.throws(() => renderArticleTemplateSource(slug, { body: " ", references: [] }), /empty/);
  for (const change of [{ citation: "" }, { anchorId: "Invalid anchor" }]) {
    const references = [{ ...reference, ...change }];
    assert.throws(() => renderArticleTemplateSource(slug, { body: "Body.", references }), /Reference/);
  }
});

test("saving preserves literal template characters and only writes published articles", async context => {
  const root = await mkdtemp(path.join(tmpdir(), "vive-article-editor-"));
  context.after(() => rm(root, { force: true, recursive: true }));

  const content = path.join(root, "src/content/articles");
  await mkdir(path.join(content, "articleTemplates"), { recursive: true });
  await copyFile(new URL("../../../src/content/articles/articleTemplate.ts", import.meta.url),
    path.join(content, "articleTemplate.ts"));

  const { slug } = articles[0];
  const template = await updateArticleTemplateContent(root, slug, articleContent);
  const saved = await import(pathToFileURL(template).href);
  assert.deepEqual(saved.default, { slug, ...articleContent });

  for (const invalid of ["../outside", "unpublished-article"]) {
    await assert.rejects(updateArticleTemplateContent(root, invalid, articleContent), /Invalid article slug/);
  }
});
