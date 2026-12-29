import { renderToString } from "react-dom/server";
import { StaticApp } from "./app/StaticApp";

export { notFoundMetadata, routeMetadata, siteMetadata } from "./app/routeMetadata";
export { privateRoutePaths } from "./app/routes";

export type RenderRouteOptions = {
  initialRenderAt: string;
};

export function renderRoute(pathname: string, { initialRenderAt }: RenderRouteOptions): string {
  return renderToString(<StaticApp initialRenderAt={initialRenderAt} location={pathname} />);
}
