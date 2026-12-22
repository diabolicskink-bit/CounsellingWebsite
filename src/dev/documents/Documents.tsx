import { useEffect, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Link, useSearchParams } from "react-router-dom";
import "./documents.css";
import DocumentsSidebar, {
  type DocumentsSidebarGroup,
} from "./DocumentsSidebar";
import Container from "../../components/Container";
import useDocumentMetadata from "../../app/useDocumentMetadata";

type DocumentCategory =
  | "guidance"
  | "reference"
  | "memory"
  | "repository"
  | "checklists"
  | "reports"
  | "research"
  | "page-plans"
  | "plans"
  | "design-system"
  | "design-system-legacy";

type DocumentItem = {
  category: DocumentCategory;
  content: string;
  path: string;
  title: string;
};

const categoryMeta: Array<{
  emptyLabel: string;
  key: DocumentCategory;
  label: string;
}> = [
  { key: "guidance", label: "Guidance", emptyLabel: "No guidance documents yet." },
  { key: "reference", label: "Reference", emptyLabel: "No reference documents yet." },
  { key: "memory", label: "Project memory", emptyLabel: "No project memory yet." },
  { key: "repository", label: "Repository", emptyLabel: "No repository guides yet." },
  {
    key: "checklists",
    label: "Checklists",
    emptyLabel: "No checklists yet.",
  },
  {
    key: "reports",
    label: "Reports",
    emptyLabel: "No reports yet.",
  },
  {
    key: "research",
    label: "Research",
    emptyLabel: "No research yet.",
  },
  {
    key: "page-plans",
    label: "Page plans",
    emptyLabel: "No page plans yet.",
  },
  {
    key: "plans",
    label: "Plans",
    emptyLabel: "No plans yet.",
  },
  {
    key: "design-system",
    label: "Design system",
    emptyLabel: "No design-system documents yet.",
  },
  {
    key: "design-system-legacy",
    label: "Design system legacy",
    emptyLabel: "No legacy design-system documents yet.",
  },
];

const markdownFiles = import.meta.glob(
  [
    "../../../docs/**/*.md",
    "../../../README.md",
    "../../../AGENTS.md",
    "../../../PRODUCT.md",
    "../../../tests/README.md",
    "../../../database/**/README.md",
  ],
  {
    eager: true,
    import: "default",
    query: "?raw",
  },
) as Record<string, string>;

const statusClassNames: Record<string, string> = {
  "actioned": "actioned",
  "bucket": "bucket",
  "consolidate candidate": "consolidate-candidate",
  "delete candidate": "delete-candidate",
  "expanded": "expanded",
  "fail": "fail",
  "keep": "keep",
  "keep, document": "keep-document",
  "move candidate": "move-candidate",
  "n/a": "na",
  "not checked": "not-checked",
  "not reviewed": "not-reviewed",
  "partial": "partial",
  "pass": "pass",
  "restructure candidate": "restructure-candidate",
  "reviewing": "reviewing",
};

function normalizePath(modulePath: string) {
  return modulePath.replace(/^(\.\.\/)+/, "").replace(/\\/g, "/");
}

function humanizeFileName(value: string) {
  return value
    .replace(/\.md$/i, "")
    .replace(/[-_]+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function extractTitle(content: string, path: string) {
  const headingMatch = content.match(/^#\s+(.+)$/m);

  if (headingMatch) {
    return headingMatch[1].trim();
  }

  const segments = path.split("/");
  const fileName = segments[segments.length - 1] ?? path;

  if (fileName.toLowerCase() === "readme.md") {
    return humanizeFileName(segments[segments.length - 2] ?? fileName);
  }

  return humanizeFileName(fileName);
}

function getCategory(path: string): DocumentCategory {
  if (path.startsWith("docs/guidance/")) return "guidance";
  if (path.startsWith("docs/reference/")) return "reference";
  if (path.startsWith("docs/memory/")) return "memory";
  if (path.startsWith("docs/design-system/legacy/")) return "design-system-legacy";
  if (path.startsWith("docs/design-system/")) return "design-system";
  if (path.startsWith("docs/checklists/")) return "checklists";
  if (path.startsWith("docs/reports/")) return "reports";
  if (path.startsWith("docs/research/") || path.startsWith("docs/market-research/")) return "research";
  if (path.startsWith("docs/page-plan/")) return "page-plans";
  if (path.startsWith("docs/plans/")) return "plans";
  return "repository";
}

function compareDocuments(a: DocumentItem, b: DocumentItem) {
  const categoryOrder = categoryMeta.map((category) => category.key);
  const categoryDifference = categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category);

  if (categoryDifference !== 0) {
    return categoryDifference;
  }

  return b.path.localeCompare(a.path);
}

function resolveMarkdownPath(currentPath: string, href: string) {
  try {
    const resolvedUrl = new URL(href, `https://documents.local/${currentPath}`);
    const normalizedPath = decodeURIComponent(resolvedUrl.pathname.replace(/^\//, ""));

    if (!normalizedPath.endsWith(".md")) {
      return null;
    }

    return normalizedPath;
  } catch {
    return null;
  }
}

function getStatusClassName(children: unknown) {
  const label = String(children).trim();
  const statusKey = label.toLowerCase();
  const modifier = statusClassNames[statusKey];

  return modifier ? `documents-status documents-status--${modifier}` : null;
}

const documents = Object.entries(markdownFiles)
  .map(([modulePath, content]) => {
    const path = normalizePath(modulePath);

    return {
      category: getCategory(path),
      content,
      path,
      title: extractTitle(content, path),
    } satisfies DocumentItem;
  })
  .sort(compareDocuments);

const documentLookup = new Map(documents.map((document) => [document.path, document]));

export default function Documents() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedPath = searchParams.get("doc");
  const selectedDocument = documents.find((document) => document.path === requestedPath) ?? documents[0] ?? null;

  useDocumentMetadata(
    "Documents | Vive Counselling",
    "Developer-only markdown reader for project guidance, current and legacy design-system records, research, and working documents."
  );

  const groups = useMemo<DocumentsSidebarGroup[]>(
    () =>
      categoryMeta.map((category) => ({
        key: category.key,
        label: category.label,
        emptyLabel: category.emptyLabel,
        items: documents
          .filter((document) => document.category === category.key)
          .map((document) => ({ path: document.path, title: document.title })),
      })),
    [],
  );

  useEffect(() => {
    if (!selectedDocument || requestedPath === selectedDocument.path) {
      return;
    }

    const nextSearchParams = new URLSearchParams(searchParams);
    nextSearchParams.set("doc", selectedDocument.path);
    setSearchParams(nextSearchParams, { replace: true });
  }, [requestedPath, searchParams, selectedDocument, setSearchParams]);

  const selectedCategoryLabel =
    categoryMeta.find((category) => category.key === selectedDocument?.category)?.label ?? "Documents";

  return (
    <main className="site-page documents-page">
      <section className="site-hero site-hero-surface documents-page__hero">
        <Container className="documents-page__hero-layout">
          <div className="documents-page__hero-heading">
            <p className="site-hero__eyebrow">Dev documents</p>
            <h1>Documents</h1>
          </div>
          <p className="documents-page__hero-description">
            A small reader for working guidance, project references and memory, design-system records, research, and
            plans. Drop markdown into any supported document folder and it will appear here automatically in
            development.
          </p>
        </Container>
      </section>

      <section className="documents-page__workspace" aria-label="Project documents">
        <Container className="documents-page__workspace-layout">
          <aside className="documents-page__navigation">
            <p className="documents-page__navigation-label">Library</p>
            <DocumentsSidebar groups={groups} selectedPath={selectedDocument?.path ?? null} />
          </aside>

          <div className="documents-page__content">
            <section className="documents-viewer" aria-live="polite">
              {selectedDocument ? (
                <>
                  <div className="documents-viewer__meta">
                    <span>{selectedCategoryLabel}</span>
                    <code>{selectedDocument.path}</code>
                  </div>

                  <article className="documents-viewer__article">
                    <div className="documents-markdown">
                      <ReactMarkdown
                        components={{
                          a({ href = "", children, ...props }) {
                            const linkedDocumentPath =
                              selectedDocument && !href.startsWith("#")
                                ? resolveMarkdownPath(selectedDocument.path, href)
                                : null;

                            if (linkedDocumentPath && documentLookup.has(linkedDocumentPath)) {
                              const nextSearchParams = new URLSearchParams(searchParams);
                              nextSearchParams.set("doc", linkedDocumentPath);

                              return <Link to={`/documents?${nextSearchParams.toString()}`}>{children}</Link>;
                            }

                            const isExternal = /^https?:\/\//i.test(href);

                            return (
                              <a
                                {...props}
                                href={href}
                                rel={isExternal ? "noreferrer" : undefined}
                                target={isExternal ? "_blank" : undefined}
                              >
                                {children}
                              </a>
                            );
                          },
                          code({ children, className, node: _node, ...props }) {
                            const statusClassName = className ? null : getStatusClassName(children);

                            if (statusClassName) {
                              return <span className={statusClassName}>{children}</span>;
                            }

                            return (
                              <code className={className} {...props}>
                                {children}
                              </code>
                            );
                          },
                        }}
                        remarkPlugins={[remarkGfm]}
                      >
                        {selectedDocument.content}
                      </ReactMarkdown>
                    </div>
                  </article>
                </>
              ) : (
                <div className="documents-viewer__empty">
                  <h2>No markdown files found.</h2>
                  <p>Add `.md` files under the supported `docs/` folders to populate this page.</p>
                </div>
              )}
            </section>
          </div>
        </Container>
      </section>
    </main>
  );
}
