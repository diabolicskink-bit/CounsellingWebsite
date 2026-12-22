export type AnalyticsRequest = {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
};

export type AnalyticsResponse = {
  json(body: unknown): unknown;
  setHeader(name: string, value: string): void;
  status(statusCode: number): AnalyticsResponse;
};
