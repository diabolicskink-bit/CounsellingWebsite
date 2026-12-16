import { lazy } from "react";
import { devRoutePaths } from "../app/routes";

export const devRoutes = import.meta.env.DEV ? [
  { path: devRoutePaths.articleEditor, Page: lazy(() => import("./article-editor/ArticleEditor")) },
  { path: devRoutePaths.codexTestBed, Page: lazy(() => import("./test-beds/CodexTB")) },
  { path: devRoutePaths.designSystem, Page: lazy(() => import("./design-system/DesignSystem")) },
  { path: devRoutePaths.designSystemComponents, Page: lazy(() => import("./design-system/DesignSystemComponents")) },
  { path: devRoutePaths.designSystemFoundations, Page: lazy(() => import("./design-system/DesignSystemFoundations")) },
  { path: devRoutePaths.designSystemPatterns, Page: lazy(() => import("./design-system/DesignSystemPatterns")) },
  { path: devRoutePaths.documents, Page: lazy(() => import("./documents/Documents")) },
  { path: devRoutePaths.opusTestBed, Page: lazy(() => import("./test-beds/OpusTB")) },
] : [];
