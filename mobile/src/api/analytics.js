import { api } from "./client";

const fresh = (refresh) => (refresh ? { refresh: 1 } : {});
// a long range read fresh can take a while on the server (it is kept for minutes after)
const SLOW = 90_000;

/** the web Dashboard → Analytics figures (kept on the server a few minutes) */
export const analyticsApi = {
  summary: (refresh) =>
    api
      .get("/dashboard/analytics/summary", {
        timeout: SLOW,
        params: fresh(refresh),
      })
      .then((answer) => answer.data),
  /**
   * the same figures for a date range and / or one client (agent), importer / exporter (party), port code; also the
   * money of those jobs and the same days a year before (money, lastYear)
   */
  view: ({ from, to, client, party, port }, refresh) =>
    api
      .get("/dashboard/analytics/summary", {
        timeout: SLOW,
        params: {
          ...(from && to && { from, to }),
          ...(client && { client }),
          ...(party && { party }),
          ...(port && { port }),
          ...fresh(refresh),
        },
      })
      .then((answer) => answer.data),
  /** every agent of all years, with all its jobs */
  agents: () =>
    api.get("/dashboard/analytics/agents").then((answer) => answer.data.agents),
  /** every importer / exporter one agent ever had */
  importers: (client) =>
    api
      .get("/dashboard/analytics/importers", { params: { client } })
      .then((answer) => answer.data.importers),
  yearly: (type, refresh) =>
    api
      .get("/dashboard/analytics/yearly", {
        params: { type, ...fresh(refresh) },
      })
      .then((answer) => answer.data),
  pending: (refresh) =>
    api
      .get("/dashboard/analytics/pending", { params: fresh(refresh) })
      .then((answer) => answer.data),
};
