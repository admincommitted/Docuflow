import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { SlidersHorizontal, X } from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import Text from "./Text";
import { BarList, ColumnChart } from "./Charts";
import { ErrorBox, Loading } from "./bits";
import DateField from "./DateField";
import { daysAgoIso, dmy, todayIso } from "../lib/dates";
import { Card, SectionTitle, Segmented } from "./ui";
import { analyticsApi } from "../api/analytics";
import FilterSheet, { ChipChoice, FilterGroup } from "./FilterSheet";
import SelectField from "./SelectField";
import { useTheme } from "../theme/ThemeProvider";

const TYPES = [
  { value: "Import", label: "Import" },
  { value: "Export", label: "Export" },
];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const TOP = 5;

const dayLabel = (iso) => {
  const [, month, day] = iso.split("-");
  return `${Number(day)} ${MONTHS[Number(month) - 1]}`;
};
const top = (rows, size = TOP) =>
  (rows ?? [])
    .slice(0, size)
    .map((row) => ({ label: row.name, value: row.count }));
const NO_FILTER = {
  period: "30",
  from: "",
  to: "",
  client: "",
  party: "",
  port: "",
};
const FILTER_KEYS = [
  ["client", "Agent"],
  ["party", "Importer"],
  ["port", "Port"],
];
const THIS_YEAR = Number(todayIso().slice(0, 4));
const PERIODS = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  ...[0, 1, 2, 3].map((back) => ({
    value: String(THIS_YEAR - back),
    label: String(THIS_YEAR - back),
  })),
  { value: "custom", label: "Dates" },
];
const MAX_DAYS = 366;
const DAY_MS = 86_400_000;

/** the dates of a period: 30 days = the server's own range; a year = 1 Jan to today's date of that year */
function rangeOf(filter) {
  if (filter.period === "30") return { from: "", to: "" };
  if (filter.period === "90") return { from: daysAgoIso(89), to: todayIso() };
  if (filter.period === "custom") return { from: filter.from, to: filter.to };
  return {
    from: `${filter.period}-01-01`,
    to: `${filter.period}${todayIso().slice(4)}`,
  };
}
// why the custom dates cannot be used yet (null when they can)
function rangeProblem(filter) {
  if (filter.period !== "custom") return null;
  if (!filter.from || !filter.to) return "Pick both dates";
  if (filter.from > filter.to) return 'The "from" date is after the "to" date';
  if ((new Date(filter.to) - new Date(filter.from)) / DAY_MS >= MAX_DAYS)
    return "Pick at most one year";
  return null;
}
const periodLabel = (filter, days) => {
  if (filter.period === "custom")
    return `${dmy(filter.from)} to ${dmy(filter.to)}`;
  if (filter.period.length === 4)
    return filter.period === String(THIS_YEAR)
      ? "This year so far"
      : `1 Jan to ${dmy(todayIso()).slice(0, 5)} ${filter.period}`;
  return `Last ${days} days`;
};
// a list of names with "All" on top, so a chosen name can be taken off again
const withAll = (label, options) =>
  options.length ? [{ value: "", label }, ...options] : options;
const isDefault = (filter) =>
  filter.period === "30" && !filter.client && !filter.party && !filter.port;
const rupees = (value) => {
  const amount = Math.abs(value || 0);
  const text =
    amount >= 1e7
      ? `${(amount / 1e7).toFixed(1)} Cr`
      : amount >= 1e5
        ? `${(amount / 1e5).toFixed(1)} L`
        : Math.round(amount).toLocaleString("en-IN");
  return `${value < 0 ? "−" : ""}₹${text}`;
};
const MONEY_KEYS = [
  "jobs",
  "billedJobs",
  "billed",
  "expenses",
  "billedExpenses",
  "margin",
];
const moneyOf = (split, type) =>
  Object.fromEntries(MONEY_KEYS.map((key) => [key, split?.[type]?.[key] ?? 0]));
// the names of both lists (Import and Export) once each, busiest first
const NOT_NAMES = new Set(["Name not read", "Not known"]);
const namesOf = (split) => {
  const counts = new Map();
  for (const row of [...(split?.Import ?? []), ...(split?.Export ?? [])])
    if (!NOT_NAMES.has(row.name))
      counts.set(row.name, (counts.get(row.name) ?? 0) + row.count);
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({
      value: name,
      label: name,
      hint: `${count} jobs`,
    }));
};
/** the period's names first, then the names of other periods: a list never hides a name for having no job now */
const withOlder = (inPeriod, everyone) => {
  const listed = new Set(inPeriod.map((option) => option.value));
  return [
    ...inPeriod,
    ...(everyone ?? [])
      .filter((row) => !listed.has(row.name))
      .map((row) => ({
        value: row.name,
        label: row.name,
        hint: "none in this period",
      })),
  ];
};
/** the last 12 calendar months, this one last; a month with no job is 0 */
const lastMonths = (rows) => {
  const [year, month] = todayIso().split("-").map(Number);
  return Array.from({ length: 12 }, (_, index) => {
    const at = year * 12 + (month - 1) - (11 - index);
    const y = Math.floor(at / 12);
    const m = (at % 12) + 1;
    return {
      key: `${y}-${m}`,
      label: `${MONTHS[m - 1]} ${y}`,
      short: MONTHS[m - 1],
      value: rows.find((row) => row.year === y && row.month === m)?.count ?? 0,
    };
  });
};

export const chartQueries = {
  summary: {
    queryKey: ["analytics", "summary"],
    queryFn: () => analyticsApi.summary(false),
    staleTime: 5 * 60_000,
  },
  pending: {
    queryKey: ["analytics", "pending"],
    queryFn: () => analyticsApi.pending(false),
    staleTime: 5 * 60_000,
  },
  /** a period and / or client, importer, port (the default view is summary above) */
  view: (filter) => {
    const range = rangeOf(filter);
    return {
      queryKey: [
        "analytics",
        "summary",
        range.from,
        range.to,
        filter.client,
        filter.party,
        filter.port,
      ],
      queryFn: () =>
        analyticsApi.view(
          {
            ...range,
            client: filter.client,
            party: filter.party,
            port: filter.port,
          },
          false,
        ),
      staleTime: 5 * 60_000,
    };
  },
  agents: {
    queryKey: ["analytics", "agents"],
    queryFn: () => analyticsApi.agents(),
    staleTime: 30 * 60_000,
  },
  importers: (client) => ({
    queryKey: ["analytics", "importers", client],
    queryFn: () => analyticsApi.importers(client),
    staleTime: 30 * 60_000,
  }),
  yearly: (type) => ({
    queryKey: ["analytics", "yearly", type],
    queryFn: () => analyticsApi.yearly(type, false),
    staleTime: 30 * 60_000,
  }),
};

function ChartCard({ title, note, children }) {
  return (
    <>
      <SectionTitle>{title}</SectionTitle>
      <Card>
        {children}
        {note ? (
          <Text className="mt-2 text-[11px] text-muted">{note}</Text>
        ) : null}
      </Card>
    </>
  );
}

/** "▲ 12% vs 2025": green when it went the good way, red when not */
function Change({ now, before, year, upIsGood = true }) {
  if (!before)
    return (
      <Text className="text-[11px] text-muted">
        {now ? `New vs ${year}` : `None in ${year}`}
      </Text>
    );
  const change = Math.round(((now - before) / Math.abs(before)) * 100);
  const good = change === 0 ? null : change > 0 === upIsGood;
  return (
    <Text
      className={`text-[11px] font-semibold ${good === true ? "text-emerald-600" : good === false ? "text-red-600" : "text-muted"}`}
    >
      {change > 0 ? "▲" : change < 0 ? "▼" : "="} {Math.abs(change)}% vs {year}
    </Text>
  );
}

function MoneyTile({ label, value, tone = "", children }) {
  return (
    <View className="w-1/2 p-1">
      <View className="rounded-lg bg-soft px-2.5 py-2">
        <Text className="text-[11px] font-semibold uppercase text-muted">
          {label}
        </Text>
        <Text className={`text-lg font-bold ${tone}`} numberOfLines={1}>
          {value}
        </Text>
        {children}
      </View>
    </View>
  );
}

/** Business of the shown jobs (one type): bills, expenses, profit / loss, jobs billed; each against last year. */
function BusinessCard({ data, type }) {
  const now = moneyOf(data?.money, type);
  const before = moneyOf(data?.lastYear, type);
  const year = data?.lastYear?.from?.slice(0, 4) ?? "";
  return (
    <ChartCard
      title={`${type} business`}
      note={`Profit / loss = bills − the expenses of the billed jobs · compared with the same days of ${year}`}
    >
      <View className="-m-1 flex-row flex-wrap">
        <MoneyTile label="Billed" value={rupees(now.billed)}>
          <Change now={now.billed} before={before.billed} year={year} />
        </MoneyTile>
        <MoneyTile label="Expenses" value={rupees(now.expenses)}>
          <Change
            now={now.expenses}
            before={before.expenses}
            year={year}
            upIsGood={false}
          />
        </MoneyTile>
        <MoneyTile
          label={now.margin < 0 ? "Loss" : "Profit"}
          value={rupees(Math.abs(now.margin))}
          tone={
            now.margin < 0
              ? "text-red-600"
              : now.margin > 0
                ? "text-emerald-600"
                : ""
          }
        >
          <Text className="text-[11px] text-muted">
            {year}: {rupees(before.margin)}
          </Text>
        </MoneyTile>
        <MoneyTile
          label="Jobs billed"
          value={`${now.billedJobs.toLocaleString("en-IN")} / ${now.jobs.toLocaleString("en-IN")}`}
        >
          <Change now={now.billedJobs} before={before.billedJobs} year={year} />
        </MoneyTile>
      </View>
    </ChartCard>
  );
}

/** Home → Charts: the main web Analytics figures, one series at a time (Import or Export). */
export default function HomeCharts() {
  const { colors } = useTheme();
  const [type, setType] = useState("Import");
  const [filter, setFilter] = useState(NO_FILTER);
  const [draft, setDraft] = useState(null); // the sheet's values while it is open
  const filtered = Boolean(filter.client || filter.party || filter.port);
  const all = useQuery(chartQueries.summary);
  const focus = useQuery({
    ...chartQueries.view(filter),
    enabled: !isDefault(filter),
  });
  const summary = isDefault(filter) ? all : focus;
  // the sheet offers the clients and ports of the period it shows (not only of the chosen client)
  // (dates not picked yet: the names of the last 30 days)
  const draftPeriod = draft
    ? rangeProblem(draft)
      ? NO_FILTER
      : { ...NO_FILTER, period: draft.period, from: draft.from, to: draft.to }
    : null;
  const periodAll = useQuery({
    ...chartQueries.view(draftPeriod ?? NO_FILTER),
    enabled: Boolean(draftPeriod) && !isDefault(draftPeriod),
  });
  const optionsFrom =
    draftPeriod && !isDefault(draftPeriod) ? periodAll.data : all.data;
  // the first box: agents only, every one of them
  const agents = useQuery({ ...chartQueries.agents, enabled: Boolean(draft) });
  const agentOptions = useMemo(
    () => withOlder(namesOf(optionsFrom?.clients), agents.data),
    [optionsFrom, agents.data],
  );
  const partyOptionsAll = useMemo(
    () => namesOf(optionsFrom?.parties),
    [optionsFrom],
  );
  const portOptions = useMemo(() => namesOf(optionsFrom?.ports), [optionsFrom]);
  // the second box: every importer / exporter the chosen agent ever had, with its jobs of the period
  const importers = useQuery({
    ...chartQueries.importers(draft?.client ?? ""),
    enabled: Boolean(draft?.client),
  });
  const ofClient = useQuery({
    ...chartQueries.view({
      ...(draftPeriod ?? NO_FILTER),
      client: draft?.client ?? "",
    }),
    enabled: Boolean(draftPeriod && draft?.client),
  });
  const clientParties = useMemo(
    () =>
      ofClient.data
        ? withOlder(namesOf(ofClient.data.parties), importers.data)
        : (importers.data ?? []).map(({ name }) => ({
            value: name,
            label: name,
          })),
    [ofClient.data, importers.data],
  );
  const partyOptions = draft?.client ? clientParties : partyOptionsAll;
  // an agent with one importer: picked for you
  const only =
    draft?.client && importers.data?.length === 1 ? importers.data[0].name : "";
  if (only && draft.party !== only)
    setDraft((current) => ({ ...current, party: only }));
  const problem = draft ? rangeProblem(draft) : null;
  // a filter whose jobs are all of the other type (an exporter while on Import): move to that tab, once per answer
  const [seen, setSeen] = useState(null);
  if (!isDefault(filter) && summary.data && summary.data !== seen) {
    setSeen(summary.data);
    const count = (name) =>
      (summary.data.perDay ?? []).reduce(
        (sum, day) => sum + (day[name] ?? 0),
        0,
      );
    const other = type === "Import" ? "Export" : "Import";
    if (!count(type) && count(other)) setType(other);
  }
  const pending = useQuery({
    ...chartQueries.pending,
    enabled: type === "Import",
  });
  const yearly = useQuery(chartQueries.yearly(type));

  const perDay = useMemo(
    () =>
      (summary.data?.perDay ?? []).map((day) => ({
        key: day.date,
        label: dayLabel(day.date),
        short: dayLabel(day.date),
        value: day[type] ?? 0,
      })),
    [summary.data, type],
  );
  const months = useMemo(
    () => (yearly.data ? lastMonths(yearly.data.rows) : []),
    [yearly.data],
  );
  const dayTotal = perDay.reduce((sum, day) => sum + day.value, 0);

  return (
    <View>
      <View className="mt-2 flex-row items-center gap-2">
        <View className="flex-1">
          <Segmented small options={TYPES} value={type} onChange={setType} />
        </View>
        <Pressable
          onPress={() => setDraft(filter)}
          accessibilityRole="button"
          accessibilityLabel="Filter by period, client, importer or port"
          className={`h-8 flex-row items-center gap-1.5 rounded-lg border px-3 active:opacity-70 ${!isDefault(filter) ? "border-transparent bg-primary" : "border-line bg-card"}`}
        >
          <SlidersHorizontal
            size={14}
            color={!isDefault(filter) ? "#ffffff" : colors.ink}
          />
          <Text
            className="text-xs font-semibold"
            style={!isDefault(filter) ? { color: "#ffffff" } : undefined}
          >
            Filter
          </Text>
        </Pressable>
      </View>
      {!isDefault(filter) ? (
        <View className="mt-2 flex-row flex-wrap gap-2">
          {[["period", "Period"], ...FILTER_KEYS]
            .filter(([key]) =>
              key === "period" ? filter.period !== "30" : filter[key],
            )
            .map(([key, label]) => (
              <Pressable
                key={key}
                // the importer belongs to the client: taking the client off takes it off too
                onPress={() =>
                  setFilter((current) =>
                    key === "period"
                      ? { ...current, period: "30", from: "", to: "" }
                      : {
                          ...current,
                          [key]: "",
                          ...(key === "client" && { party: "" }),
                        },
                  )
                }
                accessibilityLabel={`Remove the ${label.toLowerCase()} filter`}
                className="max-w-full flex-row items-center gap-1 rounded-full bg-soft py-1 pl-3 pr-2"
              >
                <Text className="shrink text-xs" numberOfLines={1}>
                  <Text className="text-xs text-muted">{label}: </Text>
                  <Text className="text-xs font-semibold">
                    {key === "period"
                      ? periodLabel(filter, perDay.length)
                      : filter[key]}
                  </Text>
                </Text>
                <X size={13} color={colors.muted} />
              </Pressable>
            ))}
        </View>
      ) : null}

      {summary.isLoading ? (
        <View className="mt-3">
          <Loading label="Loading charts…" kind="chart" count={3} />
        </View>
      ) : summary.error ? (
        <View className="mt-3">
          <ErrorBox
            message={summary.error.message}
            onRetry={() => summary.refetch()}
          />
        </View>
      ) : (
        <>
          <BusinessCard data={summary.data} type={type} />

          <ChartCard
            title={`${type} jobs per day${filter.party ? " · this importer" : filter.client ? " · this client" : filter.port ? ` · ${filter.port}` : ""}`}
            note={`${dayTotal.toLocaleString("en-IN")} jobs · ${periodLabel(filter, perDay.length)} · tap a bar to read it`}
          >
            <ColumnChart data={perDay} />
          </ChartCard>

          {type === "Import" && !filtered ? (
            <ChartCard
              title="Waiting for release (days)"
              note="Import jobs filed but not released yet, by how long they wait"
            >
              {pending.isLoading ? (
                <Loading kind="bars" height={90} />
              ) : pending.data ? (
                <BarList
                  data={pending.data.release.buckets.map((bucket) => ({
                    label: bucket.label,
                    value: bucket.count,
                  }))}
                />
              ) : null}
            </ChartCard>
          ) : null}

          {!filter.client && !filter.party && !filter.port ? (
            <ChartCard
              title="Top clients (agents)"
              note={`${periodLabel(filter, perDay.length)}${
                summary.data.noAgent?.[type]
                  ? ` · ${summary.data.noAgent[type].toLocaleString("en-IN")} jobs have no agent filled in`
                  : ""
              }`}
            >
              <BarList data={top(summary.data.clients?.[type])} unit="jobs" />
            </ChartCard>
          ) : null}

          {filter.port && !filter.party ? (
            <ChartCard
              title={`Parties at ${filter.port}`}
              note={`${(summary.data.parties?.[type] ?? []).length} came to this port · ${periodLabel(filter, perDay.length)} · jobs each`}
            >
              <BarList
                data={top(summary.data.parties?.[type], 15)}
                unit="jobs"
              />
            </ChartCard>
          ) : !filter.party ? (
            <ChartCard
              title={
                filter.client
                  ? `Importers / exporters of this client`
                  : `Top ${type.toLowerCase()} parties`
              }
              note={periodLabel(filter, perDay.length)}
            >
              <BarList
                data={top(
                  summary.data.parties?.[type],
                  filter.client ? 15 : TOP,
                )}
                unit="jobs"
              />
            </ChartCard>
          ) : null}

          {filter.party ? (
            <ChartCard
              title="Ports this importer used"
              note={`${periodLabel(filter, perDay.length)} · jobs at each port`}
            >
              <BarList data={top(summary.data.ports?.[type], 10)} unit="jobs" />
            </ChartCard>
          ) : !filter.port ? (
            <ChartCard title="Top ports">
              <BarList data={top(summary.data.ports?.[type])} unit="jobs" />
            </ChartCard>
          ) : null}

          {type === "Import" ? (
            <ChartCard title="Top countries of origin">
              <BarList data={top(summary.data.origins?.Import)} unit="jobs" />
            </ChartCard>
          ) : null}

          {!filtered ? (
            <ChartCard
              title={`${type} jobs per month`}
              note="Last 12 months · tap a bar to read it"
            >
              {yearly.isLoading ? (
                <Loading kind="bars" height={100} />
              ) : (
                <ColumnChart data={months} height={100} />
              )}
            </ChartCard>
          ) : null}
        </>
      )}

      <FilterSheet
        open={Boolean(draft)}
        title="Analytics filter"
        onClose={() => setDraft(null)}
        onReset={() => setDraft(NO_FILTER)}
        applyHint={problem}
        onApply={() => {
          setFilter(draft);
          setDraft(null);
        }}
      >
        {draft ? (
          <>
            <FilterGroup title="Period">
              <ChipChoice
                options={PERIODS}
                value={draft.period}
                onChange={(period) =>
                  setDraft((current) => ({ ...current, period }))
                }
              />
              {draft.period === "custom" ? (
                <View className="mt-3 flex-row gap-2">
                  <View className="flex-1">
                    <DateField
                      label="From"
                      value={draft.from}
                      chips={false}
                      onChange={(from) =>
                        setDraft((current) => ({ ...current, from }))
                      }
                    />
                  </View>
                  <View className="flex-1">
                    <DateField
                      label="To"
                      value={draft.to}
                      chips={false}
                      onChange={(to) =>
                        setDraft((current) => ({ ...current, to }))
                      }
                    />
                  </View>
                </View>
              ) : (
                <Text className="mt-1.5 text-[11px] text-muted">
                  A year shows 1 Jan to today&apos;s date of that year.
                </Text>
              )}
            </FilterGroup>
            <FilterGroup title="Agent">
              <SelectField
                title="Agent"
                placeholder="All agents · search a name"
                value={draft.client}
                options={withAll("All agents", agentOptions)}
                onChange={(client) =>
                  setDraft((current) => ({ ...current, client, party: "" }))
                }
              />
            </FilterGroup>
            <FilterGroup
              title={
                draft.client
                  ? `Importer / exporter of this agent${importers.data ? ` (${importers.data.length})` : ""}`
                  : "Importer / exporter"
              }
            >
              <SelectField
                title="Importer / exporter"
                placeholder={
                  draft.client && importers.isLoading
                    ? "Loading this agent’s names…"
                    : "All of them · search a name"
                }
                value={draft.party}
                options={withAll(
                  draft.client
                    ? "All of this agent"
                    : "All importers / exporters",
                  partyOptions,
                )}
                onChange={(party) =>
                  setDraft((current) => ({ ...current, party }))
                }
              />
            </FilterGroup>
            <FilterGroup title="Port code">
              <SelectField
                title="Port code"
                placeholder="All ports · search e.g. INDEL4"
                value={draft.port}
                options={withAll("All ports", portOptions)}
                onChange={(port) =>
                  setDraft((current) => ({ ...current, port }))
                }
              />
            </FilterGroup>
            <Text className="text-xs text-muted">
              An agent shows all its importers together; pick one of them to see
              only that one. Jobs with no agent filled in come only under their
              importer. A port alone shows each party that came there.
            </Text>
          </>
        ) : null}
      </FilterSheet>
    </View>
  );
}
