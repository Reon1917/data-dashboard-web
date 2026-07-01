"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Kpis = {
  revenue: number;
  quantity: number;
  orderCount: number;
  uniqueOrderCount: number;
  averageOrderValue: number;
  averageUnitPrice: number;
};

type MetricRow = Kpis & Record<string, string | number>;
type OrderRecord = {
  orderId: number;
  orderDate: string;
  year: number;
  month: number;
  monthName: string;
  quarter: number;
  quarterLabel: string;
  productName: string;
  category: string;
  region: string;
  customerType: string;
  paymentMethod: string;
  quantity: number;
  unitPrice: number;
  totalSales: number;
};

type FilterKey = "category" | "region" | "customerType" | "paymentMethod" | "productName";
type Filters = Record<FilterKey, string>;
type PeriodOption = {
  id: string;
  label: string;
  startYear: number;
  endYear: number;
};

type YearPayload = {
  year: number;
  kpis: Kpis;
  monthlyTrend: MetricRow[];
  quarterlyTrend: MetricRow[];
  categoryBreakdown: MetricRow[];
  regionBreakdown: MetricRow[];
  paymentMethodBreakdown: MetricRow[];
  customerTypeBreakdown: MetricRow[];
  topProducts: MetricRow[];
  records: OrderRecord[];
};

export type DashboardData = {
  metadata: {
    rowCount: number;
    uniqueOrderCount: number;
    dateRange: { start: string; end: string };
    availableYears: number[];
    dimensions: {
      categories: string[];
      regions: string[];
      customerTypes: string[];
      paymentMethods: string[];
      products: string[];
    };
  };
  overview: {
    kpis: Kpis;
    yearlySummary: MetricRow[];
    monthlyTrend: MetricRow[];
    categoryBreakdown: MetricRow[];
    regionBreakdown: MetricRow[];
    paymentMethodBreakdown: MetricRow[];
    customerTypeBreakdown: MetricRow[];
    topProducts: MetricRow[];
  };
  years: Record<string, YearPayload>;
};

const allValue = "All";
const allYearsValue = "all-years";
const customPeriodValue = "custom-range";

const chartColors = [
  "var(--color-chart-a)",
  "var(--color-chart-b)",
  "var(--color-chart-c)",
  "var(--color-chart-d)",
  "var(--color-chart-e)",
];

const customerTypeOrder = ["Premium", "New", "Returning"];
const customerTypeColors: Record<string, string> = {
  New: "var(--color-customer-new)",
  Premium: "var(--color-customer-premium)",
  Returning: "var(--color-customer-returning)",
};

const money = new Intl.NumberFormat("en-US", {
  currency: "INR",
  maximumFractionDigits: 0,
  style: "currency",
});

const compactMoney = new Intl.NumberFormat("en-US", {
  currency: "INR",
  maximumFractionDigits: 1,
  notation: "compact",
  style: "currency",
});

const integer = new Intl.NumberFormat("en-US");

function formatMoney(value: number) {
  return money.format(value);
}

function formatCompactMoney(value: number) {
  return compactMoney.format(value);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function emptyKpis(): Kpis {
  return {
    revenue: 0,
    quantity: 0,
    orderCount: 0,
    uniqueOrderCount: 0,
    averageOrderValue: 0,
    averageUnitPrice: 0,
  };
}

function summarizeRecords(records: OrderRecord[]): Kpis {
  if (!records.length) {
    return emptyKpis();
  }

  const revenue = records.reduce((sum, row) => sum + row.totalSales, 0);
  const quantity = records.reduce((sum, row) => sum + row.quantity, 0);
  const unitPrice = records.reduce((sum, row) => sum + row.unitPrice, 0);

  return {
    revenue,
    quantity,
    orderCount: records.length,
    uniqueOrderCount: new Set(records.map((row) => row.orderId)).size,
    averageOrderValue: revenue / records.length,
    averageUnitPrice: unitPrice / records.length,
  };
}

function rowsToMetric(records: OrderRecord[]): Omit<Kpis, "revenue"> & { revenue: number } {
  return summarizeRecords(records);
}

function groupRecords(records: OrderRecord[], key: FilterKey): MetricRow[] {
  const grouped = new Map<string, OrderRecord[]>();

  for (const record of records) {
    const value = String(record[key]);
    grouped.set(value, [...(grouped.get(value) ?? []), record]);
  }

  return [...grouped.entries()]
    .map(([value, rows]) => ({
      [key]: value,
      ...rowsToMetric(rows),
    }))
    .sort((a, b) => Number(b.revenue) - Number(a.revenue));
}

function orderedCustomerTypes(types: string[]) {
  return [
    ...customerTypeOrder.filter((type) => types.includes(type)),
    ...types.filter((type) => !customerTypeOrder.includes(type)).sort(),
  ];
}

function sortCustomerTypeRows(rows: MetricRow[]) {
  const rank = new Map(customerTypeOrder.map((type, index) => [type, index]));

  return [...rows].sort(
    (a, b) =>
      (rank.get(String(a.customerType)) ?? customerTypeOrder.length) -
      (rank.get(String(b.customerType)) ?? customerTypeOrder.length),
  );
}

function getCustomerTypeColor(customerType: string, index = 0) {
  return customerTypeColors[customerType] ?? chartColors[index % chartColors.length];
}

function buildPeriodOptions(years: number[]): PeriodOption[] {
  if (!years.length) {
    return [];
  }

  const firstYear = years[0];
  const lastYear = years[years.length - 1];
  const ranges: PeriodOption[] = [];

  if (years.length >= 4) {
    const firstRangeEnd = years[Math.min(2, years.length - 1)];
    ranges.push({
      id: `${firstYear}-${firstRangeEnd}`,
      label: `${firstYear}-${firstRangeEnd}`,
      startYear: firstYear,
      endYear: firstRangeEnd,
    });

    if (firstRangeEnd < lastYear) {
      ranges.push({
        id: `${firstRangeEnd + 1}-${lastYear}`,
        label: `${firstRangeEnd + 1}-${lastYear}`,
        startYear: firstRangeEnd + 1,
        endYear: lastYear,
      });
    }
  }

  return [
    {
      id: allYearsValue,
      label: "All years",
      startYear: firstYear,
      endYear: lastYear,
    },
    ...ranges,
    ...years.map((year) => ({
      id: String(year),
      label: String(year),
      startYear: year,
      endYear: year,
    })),
    {
      id: customPeriodValue,
      label: "Custom range",
      startYear: firstYear,
      endYear: lastYear,
    },
  ];
}

function monthlyRecords(records: OrderRecord[], baseMonths: MetricRow[]): MetricRow[] {
  return baseMonths.map((month) => {
    const rows = records.filter(
      (record) => record.year === month.year && record.month === month.month,
    );
    const periodLabel =
      baseMonths.length > 12 ? `${month.monthName} ${month.year}` : String(month.monthName);

    return {
      month: month.month,
      monthName: month.monthName,
      periodLabel,
      year: month.year,
      yearMonth: month.yearMonth,
      ...rowsToMetric(rows),
    };
  });
}

function topProducts(records: OrderRecord[]): MetricRow[] {
  return groupRecords(records, "productName").slice(0, 10);
}

function customerTypeByRegion(records: OrderRecord[], customerTypes: string[]): MetricRow[] {
  const grouped = new Map<string, OrderRecord[]>();

  for (const record of records) {
    grouped.set(record.region, [...(grouped.get(record.region) ?? []), record]);
  }

  return [...grouped.entries()]
    .map(([region, rows]) => {
      const row: MetricRow = {
        region,
        ...rowsToMetric(rows),
      };

      for (const customerType of customerTypes) {
        row[customerType] = rows
          .filter((record) => record.customerType === customerType)
          .reduce((sum, record) => sum + record.totalSales, 0);
      }

      return row;
    })
    .sort((a, b) => Number(b.revenue) - Number(a.revenue));
}

function StatCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <article className="metric-card">
      <p className="metric-card__label">{label}</p>
      <strong>{value}</strong>
      <span>{detail}</span>
    </article>
  );
}

function Selector({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="filter-control">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value={allValue}>{allValue}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

function PeriodSelector({
  years,
  options,
  selectedPeriod,
  customStartYear,
  customEndYear,
  onPeriodChange,
  onCustomStartChange,
  onCustomEndChange,
}: {
  years: number[];
  options: PeriodOption[];
  selectedPeriod: string;
  customStartYear: number;
  customEndYear: number;
  onPeriodChange: (value: string) => void;
  onCustomStartChange: (value: number) => void;
  onCustomEndChange: (value: number) => void;
}) {
  return (
    <div className="period-selector">
      <label className="filter-control">
        <span>Period</span>
        <select value={selectedPeriod} onChange={(event) => onPeriodChange(event.target.value)}>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {selectedPeriod === customPeriodValue ? (
        <div className="period-selector__range" aria-label="Custom year range">
          <label className="filter-control">
            <span>From</span>
            <select
              value={customStartYear}
              onChange={(event) => onCustomStartChange(Number(event.target.value))}
            >
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-control">
            <span>To</span>
            <select
              value={customEndYear}
              onChange={(event) => onCustomEndChange(Number(event.target.value))}
            >
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
    </div>
  );
}

function Panel({
  title,
  description,
  children,
  className = "",
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel__head">
        <h2>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ dataKey?: string | number; name: string; value: number }>;
  label?: string;
}) {
  if (!active || !payload?.length) {
    return null;
  }

  function isCurrencyItem(item: { dataKey?: string | number; name: string }) {
    const dataKey = String(item.dataKey ?? "");
    const name = item.name.toLowerCase();

    return (
      dataKey === "revenue" ||
      dataKey === "totalSales" ||
      dataKey === "unitPrice" ||
      dataKey === "averageOrderValue" ||
      dataKey === "averageUnitPrice" ||
      customerTypeOrder.includes(dataKey) ||
      name.includes("revenue") ||
      name.includes("sales") ||
      name.includes("price") ||
      name.includes("value")
    );
  }

  return (
    <div className="chart-tooltip">
      <p>{label}</p>
      {payload.map((item) => (
        <span key={item.name}>
          {item.name}: {isCurrencyItem(item) ? formatMoney(item.value) : integer.format(item.value)}
        </span>
      ))}
    </div>
  );
}

export default function DashboardClient({ data }: { data: DashboardData }) {
  const latestYear = data.metadata.availableYears.at(-1) ?? new Date().getFullYear();
  const periodOptions = useMemo(
    () => buildPeriodOptions(data.metadata.availableYears),
    [data.metadata.availableYears],
  );
  const [selectedPeriod, setSelectedPeriod] = useState(String(latestYear));
  const [customStartYear, setCustomStartYear] = useState(data.metadata.availableYears[0]);
  const [customEndYear, setCustomEndYear] = useState(latestYear);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>({
    category: allValue,
    region: allValue,
    customerType: allValue,
    paymentMethod: allValue,
    productName: allValue,
  });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const orderedCustomerTypeOptions = useMemo(
    () => orderedCustomerTypes(data.metadata.dimensions.customerTypes),
    [data.metadata.dimensions.customerTypes],
  );

  const customPeriod = useMemo<PeriodOption>(() => {
    const startYear = Math.min(customStartYear, customEndYear);
    const endYear = Math.max(customStartYear, customEndYear);

    return {
      id: customPeriodValue,
      label: `${startYear}-${endYear}`,
      startYear,
      endYear,
    };
  }, [customEndYear, customStartYear]);
  const activePeriod =
    selectedPeriod === customPeriodValue
      ? customPeriod
      : (periodOptions.find((period) => period.id === selectedPeriod) ??
        periodOptions.find((period) => period.id === String(latestYear)) ??
        periodOptions[0]);
  const activePeriodLabel = activePeriod?.label ?? String(latestYear);
  const activePeriodRecords = useMemo(() => {
    if (!activePeriod) {
      return [];
    }

    return data.metadata.availableYears
      .filter((year) => year >= activePeriod.startYear && year <= activePeriod.endYear)
      .flatMap((year) => data.years[String(year)]?.records ?? []);
  }, [activePeriod, data.metadata.availableYears, data.years]);
  const activePeriodMonths = useMemo(() => {
    if (!activePeriod) {
      return [];
    }

    return data.overview.monthlyTrend.filter(
      (month) =>
        Number(month.year) >= activePeriod.startYear &&
        Number(month.year) <= activePeriod.endYear,
    );
  }, [activePeriod, data.overview.monthlyTrend]);

  const filteredBySelectors = useMemo(
    () =>
      activePeriodRecords.filter((row) =>
        (Object.entries(filters) as Array<[FilterKey, string]>).every(
          ([key, value]) => value === allValue || row[key] === value,
        ),
      ),
    [activePeriodRecords, filters],
  );

  const filteredRecords = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = filteredBySelectors;
    if (!needle) {
      return rows.slice(0, 15);
    }
    return rows
      .filter((row) =>
        [
          row.productName,
          row.category,
          row.region,
          row.customerType,
          row.paymentMethod,
          String(row.orderId),
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle),
      )
      .slice(0, 15);
  }, [filteredBySelectors, query]);

  const filteredKpis = useMemo(() => summarizeRecords(filteredBySelectors), [filteredBySelectors]);
  const filteredMonthlyTrend = useMemo(
    () => monthlyRecords(filteredBySelectors, activePeriodMonths),
    [activePeriodMonths, filteredBySelectors],
  );
  const filteredCategoryBreakdown = useMemo(
    () => groupRecords(filteredBySelectors, "category"),
    [filteredBySelectors],
  );
  const filteredRegionBreakdown = useMemo(
    () => groupRecords(filteredBySelectors, "region"),
    [filteredBySelectors],
  );
  const filteredPaymentBreakdown = useMemo(
    () => groupRecords(filteredBySelectors, "paymentMethod"),
    [filteredBySelectors],
  );
  const filteredCustomerBreakdown = useMemo(
    () => sortCustomerTypeRows(groupRecords(filteredBySelectors, "customerType")),
    [filteredBySelectors],
  );
  const filteredTopProducts = useMemo(() => topProducts(filteredBySelectors), [filteredBySelectors]);
  const customerRegionBreakdown = useMemo(
    () => customerTypeByRegion(filteredBySelectors, orderedCustomerTypeOptions),
    [filteredBySelectors, orderedCustomerTypeOptions],
  );

  const bestMonth = filteredMonthlyTrend.reduce<MetricRow | null>(
    (best, row) => (!best || row.revenue > best.revenue ? row : best),
    null,
  );
  const topCategory = filteredCategoryBreakdown[0];
  const topRegion = filteredRegionBreakdown[0];
  const activeFilterCount = Object.values(filters).filter((value) => value !== allValue).length;

  function setFilter(key: FilterKey, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function resetFilters() {
    setFilters({
      category: allValue,
      region: allValue,
      customerType: allValue,
      paymentMethod: allValue,
      productName: allValue,
    });
    setQuery("");
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(true);
      }
      if (event.key === "Escape") {
        setPaletteOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (paletteOpen) {
      searchRef.current?.focus();
    }
  }, [paletteOpen]);

  return (
    <div className="dashboard-shell">
      <header className="topbar">
        <a className="wordmark" href="#overview" aria-label="Commerce Lens home">
          Commerce Lens
        </a>
        <button
          className="search-pill"
          type="button"
          onClick={() => setPaletteOpen(true)}
          aria-label="Open dashboard search"
        >
          <span aria-hidden="true">⌕</span>
          <span>Search dashboard</span>
          <kbd>⌘K</kbd>
        </button>
        <nav className="topbar__links" aria-label="Dashboard sections">
          <a href="#trends">Trends</a>
          <a href="#segments">Segments</a>
          <a href="#orders">Orders</a>
        </nav>
      </header>

      {paletteOpen ? (
        <div className="command-layer" role="presentation">
          <button
            className="command-layer__backdrop"
            type="button"
            aria-label="Close command palette"
            onClick={() => setPaletteOpen(false)}
          />
          <div
            className="command-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Dashboard command palette"
          >
            <div className="command-panel__field">
              <span aria-hidden="true">⌕</span>
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search product, region, payment"
              />
              <kbd>esc</kbd>
            </div>
            <div className="command-panel__group">
              <p>Choose period</p>
              <div className="command-panel__years">
                {periodOptions.map((period) => (
                  <button
                    key={period.id}
                    className={period.id === selectedPeriod ? "is-active" : ""}
                    type="button"
                    onClick={() => {
                      setSelectedPeriod(period.id);
                      setPaletteOpen(false);
                    }}
                  >
                    {period.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="command-panel__group">
              <p>Quick context</p>
              <button
                type="button"
                onClick={() => setFilter("category", String(topCategory?.category ?? allValue))}
              >
                Top category: {topCategory?.category}
              </button>
              <button
                type="button"
                onClick={() => setFilter("region", String(topRegion?.region ?? allValue))}
              >
                Top region: {topRegion?.region}
              </button>
            </div>
            <div className="command-panel__group">
              <p>Search rows</p>
              <button type="button" onClick={() => setQuery("Card")}>
                Card payments
              </button>
              <button type="button" onClick={() => setQuery("Laptop")}>
                Laptop orders
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <main>
        <section className="hero-workbench" id="overview">
          <div className="hero-workbench__copy">
            <p className="status-line">
              {formatDate(data.metadata.dateRange.start)} to{" "}
              {formatDate(data.metadata.dateRange.end)}
            </p>
            <h1>Ecommerce sales, ready to inspect.</h1>
            <p>
              A period-switchable dashboard for revenue, demand, category mix,
              region performance, and order-level review.
            </p>
          </div>
          <PeriodSelector
            years={data.metadata.availableYears}
            options={periodOptions}
            selectedPeriod={selectedPeriod}
            customStartYear={customStartYear}
            customEndYear={customEndYear}
            onPeriodChange={setSelectedPeriod}
            onCustomStartChange={setCustomStartYear}
            onCustomEndChange={setCustomEndYear}
          />
        </section>

        <section className="filter-bench" aria-label="Dashboard filters">
          <div className="filter-bench__head">
            <div>
              <h2>Selectors</h2>
              <p>
                Showing {integer.format(filteredBySelectors.length)} of{" "}
                {integer.format(activePeriodRecords.length)} rows for {activePeriodLabel}.
              </p>
            </div>
            <button
              className="filter-reset"
              type="button"
              onClick={resetFilters}
              disabled={!activeFilterCount && !query}
            >
              Reset filters
            </button>
          </div>
          <div className="filter-grid">
            <Selector
              label="Category"
              value={filters.category}
              options={data.metadata.dimensions.categories}
              onChange={(value) => setFilter("category", value)}
            />
            <Selector
              label="Region"
              value={filters.region}
              options={data.metadata.dimensions.regions}
              onChange={(value) => setFilter("region", value)}
            />
            <Selector
              label="Customer"
              value={filters.customerType}
              options={orderedCustomerTypeOptions}
              onChange={(value) => setFilter("customerType", value)}
            />
            <Selector
              label="Payment"
              value={filters.paymentMethod}
              options={data.metadata.dimensions.paymentMethods}
              onChange={(value) => setFilter("paymentMethod", value)}
            />
            <Selector
              label="Product"
              value={filters.productName}
              options={data.metadata.dimensions.products}
              onChange={(value) => setFilter("productName", value)}
            />
          </div>
          {activeFilterCount ? (
            <div className="active-filters" aria-label="Active filters">
              {(Object.entries(filters) as Array<[FilterKey, string]>)
                .filter(([, value]) => value !== allValue)
                .map(([key, value]) => (
                  <button key={key} type="button" onClick={() => setFilter(key, allValue)}>
                    {value}
                    <span aria-hidden="true">×</span>
                  </button>
                ))}
            </div>
          ) : null}
        </section>

        <section className="metric-grid" aria-label={`${activePeriodLabel} KPI summary`}>
          <StatCard
            label="Revenue"
            value={formatMoney(filteredKpis.revenue)}
            detail={`${bestMonth?.monthName ?? "Peak"} led monthly sales`}
          />
          <StatCard
            label="Orders"
            value={integer.format(filteredKpis.orderCount)}
            detail={`${integer.format(filteredKpis.uniqueOrderCount)} unique IDs`}
          />
          <StatCard
            label="Units"
            value={integer.format(filteredKpis.quantity)}
            detail={`${formatMoney(filteredKpis.averageUnitPrice)} avg unit price`}
          />
          <StatCard
            label="Average order"
            value={formatMoney(filteredKpis.averageOrderValue)}
            detail={`${topCategory?.category ?? "Category"} leads the mix`}
          />
        </section>

        <section className="dashboard-grid dashboard-grid--primary" id="trends">
          <Panel
            title="Monthly revenue"
            description={`Revenue and order volume for ${activePeriodLabel}.`}
            className="panel--wide"
          >
            <div className="chart-frame chart-frame--large">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={filteredMonthlyTrend}>
                  <defs>
                    <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-accent)" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="var(--color-accent)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--color-rule-2)" vertical={false} />
                  <XAxis dataKey="periodLabel" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} tickFormatter={formatCompactMoney} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue"
                    stroke="var(--color-accent)"
                    strokeWidth={2}
                    fill="url(#revenueFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel title="Category mix" description="Revenue distribution by category.">
            <div className="chart-frame">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={filteredCategoryBreakdown}
                    dataKey="revenue"
                    nameKey="category"
                    innerRadius="58%"
                    outerRadius="82%"
                    paddingAngle={3}
                    onClick={(entry) => {
                      const category = (entry as { category?: string }).category;
                      if (category) {
                        setFilter("category", category);
                      }
                    }}
                  >
                    {filteredCategoryBreakdown.map((entry, index) => (
                      <Cell
                        key={entry.category as string}
                        fill={chartColors[index % chartColors.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                  <Legend verticalAlign="bottom" height={32} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </section>

        <section className="dashboard-grid" id="segments">
          <Panel title="Region performance" description="Revenue by operating region.">
            <div className="chart-frame">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={filteredRegionBreakdown} layout="vertical">
                  <CartesianGrid stroke="var(--color-rule-2)" horizontal={false} />
                  <XAxis type="number" hide />
                  <YAxis
                    dataKey="region"
                    type="category"
                    width={86}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar
                    dataKey="revenue"
                    name="Revenue"
                    radius={[0, 6, 6, 0]}
                    onClick={(entry) => {
                      const region = (entry as { region?: string }).region;
                      if (region) {
                        setFilter("region", region);
                      }
                    }}
                  >
                    {filteredRegionBreakdown.map((entry, index) => (
                      <Cell
                        key={entry.region as string}
                        fill={chartColors[index % chartColors.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel title="Orders and quantity" description="Monthly demand versus order lines.">
            <div className="chart-frame">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={filteredMonthlyTrend}>
                  <CartesianGrid stroke="var(--color-rule-2)" vertical={false} />
                  <XAxis dataKey="periodLabel" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="orderCount"
                    name="Orders"
                    stroke="var(--color-ink)"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="quantity"
                    name="Quantity"
                    stroke="var(--color-accent)"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel title="Top products" description="Highest revenue products in view.">
            <ol className="rank-list">
              {filteredTopProducts.slice(0, 6).map((product, index) => (
                <li key={product.productName as string}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <strong>{product.productName}</strong>
                  <em>{formatMoney(product.revenue)}</em>
                  <button
                    type="button"
                    onClick={() => setFilter("productName", String(product.productName))}
                  >
                    Focus
                  </button>
                </li>
              ))}
            </ol>
          </Panel>
        </section>

        <section className="dashboard-grid dashboard-grid--secondary">
          <Panel title="Payment method" description="Revenue split by payment choice.">
            <div className="chart-frame">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={filteredPaymentBreakdown}>
                  <CartesianGrid stroke="var(--color-rule-2)" vertical={false} />
                  <XAxis dataKey="paymentMethod" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} tickFormatter={formatCompactMoney} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar
                    dataKey="revenue"
                    name="Revenue"
                    radius={[6, 6, 0, 0]}
                    onClick={(entry) => {
                      const paymentMethod = (entry as { paymentMethod?: string }).paymentMethod;
                      if (paymentMethod) {
                        setFilter("paymentMethod", paymentMethod);
                      }
                    }}
                  >
                    {filteredPaymentBreakdown.map((entry, index) => (
                      <Cell
                        key={entry.paymentMethod as string}
                        fill={chartColors[index % chartColors.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel title="Customer type" description="Revenue by customer group.">
            <div className="chart-frame">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={filteredCustomerBreakdown}>
                  <CartesianGrid stroke="var(--color-rule-2)" vertical={false} />
                  <XAxis dataKey="customerType" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} tickFormatter={formatCompactMoney} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar
                    dataKey="revenue"
                    name="Revenue"
                    radius={[6, 6, 0, 0]}
                    onClick={(entry) => {
                      const customerType = (entry as { customerType?: string }).customerType;
                      if (customerType) {
                        setFilter("customerType", customerType);
                      }
                    }}
                  >
                    {filteredCustomerBreakdown.map((entry, index) => (
                      <Cell
                        key={entry.customerType as string}
                        fill={getCustomerTypeColor(String(entry.customerType), index)}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mini-metrics" aria-label="Customer type average order values">
              {filteredCustomerBreakdown.map((row) => (
                <button
                  key={row.customerType as string}
                  type="button"
                  onClick={() => setFilter("customerType", String(row.customerType))}
                >
                  <span>{row.customerType}</span>
                  <strong>{formatMoney(row.averageOrderValue)}</strong>
                  <em>{integer.format(row.orderCount)} orders</em>
                </button>
              ))}
            </div>
          </Panel>
        </section>

        <Panel
          title="Customer type by region"
          description="Regional revenue contribution split by customer group."
        >
          <div className="chart-frame chart-frame--large">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={customerRegionBreakdown}>
                <CartesianGrid stroke="var(--color-rule-2)" vertical={false} />
                <XAxis dataKey="region" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} tickFormatter={formatCompactMoney} />
                <Tooltip content={<ChartTooltip />} />
                <Legend />
                {orderedCustomerTypeOptions.map((customerType, index) => (
                  <Bar
                    key={customerType}
                    dataKey={customerType}
                    name={customerType}
                    fill={getCustomerTypeColor(customerType, index)}
                    radius={[6, 6, 0, 0]}
                    onClick={(entry) => {
                      const region = (entry as { region?: string }).region;
                      if (region) {
                        setFilter("region", region);
                      }
                      setFilter("customerType", customerType);
                    }}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="Order review"
          description="Search filters the current period’s transaction rows."
          className="panel--table"
        >
          <div className="table-toolbar" id="orders">
            <label htmlFor="order-search">Filter orders</label>
            <input
              id="order-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Product, region, payment"
            />
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Region</th>
                  <th>Payment</th>
                  <th>Qty</th>
                  <th>Sales</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((order, index) => (
                  <tr key={`${order.orderId}-${order.orderDate}-${index}`}>
                    <td data-label="Order">{order.orderId}</td>
                    <td data-label="Date">{formatDate(order.orderDate)}</td>
                    <td data-label="Product">
                      <strong>{order.productName}</strong>
                      <span>{order.category}</span>
                    </td>
                    <td data-label="Region">{order.region}</td>
                    <td data-label="Payment">{order.paymentMethod}</td>
                    <td data-label="Qty">{integer.format(order.quantity)}</td>
                    <td data-label="Sales">{formatMoney(order.totalSales)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </main>

      <footer className="foot-line">
        <p>
          Commerce Lens · {integer.format(data.metadata.rowCount)} rows ·{" "}
          {integer.format(data.metadata.uniqueOrderCount)} unique order IDs ·{" "}
          {data.metadata.availableYears[0]}-{latestYear}
        </p>
      </footer>
    </div>
  );
}
