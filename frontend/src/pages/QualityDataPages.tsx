import React, { useCallback, useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Boxes } from "lucide-react";
import { api, formatApiError } from "../api/client";
import {
  Card,
  EmptyState,
  ErrorAlert,
  ExpandableLogPanel,
  LoadingBlock,
  PageHeader,
  StatusBadge,
  SuccessAlert,
} from "../components/ui/Primitives";

export const DataGeneratorPage: React.FC = () => {
  const [datasets, setDatasets] = useState<any[]>([]);
  const [entityType, setEntityType] = useState("users");
  const [count, setCount] = useState(12);
  const [name, setName] = useState("QA Synthetic Users");
  const [generated, setGenerated] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get("/data-generator/datasets");
      setDatasets(res.data.items || []);
    } catch (err) {
      setError(formatApiError(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await api.post("/data-generator/generate", {
        name,
        entity_type: entityType,
        count,
        include_edge_cases: true,
      });
      setGenerated(res.data.dataset);
      load();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        section="07 / SYNTHETIC DATA WORKBENCH"
        title="Synthetic Test Data Generator"
        subtitle="Generates PII-free synthetic users, orders, API payloads, and boundary/invalid edge cases"
      />
      {error && <ErrorAlert message={error} />}

      <Card className="mb-6">
        <form onSubmit={generate} className="grid gap-3 sm:grid-cols-4">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Dataset Name"
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          />
          <select
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          >
            <option value="users">Synthetic Users</option>
            <option value="orders">Orders & Transactions</option>
            <option value="api_payloads">API Payloads</option>
          </select>
          <input
            type="number"
            min={1}
            max={200}
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          />
          <button
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 border border-[#242724] bg-[#E66B36] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#242724] disabled:opacity-50"
          >
            <Boxes className="h-3.5 w-3.5" />
            {loading ? "GENERATING..." : "Generate Dataset"}
          </button>
        </form>
      </Card>

      {generated && (
        <div className="mb-6 space-y-3">
          <SuccessAlert
            message={`Generated ${generated.record_count} PII-safe synthetic records (Validation passed: ${generated.validation_passed})`}
          />
          <ExpandableLogPanel
            title={`Generated JSON Payload (${generated.record_count} records)`}
            content={JSON.stringify(generated.records, null, 2)}
            defaultOpen
          />
        </div>
      )}

      <Card>
        <h3 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
          Dataset Registry
        </h3>
        {datasets.length === 0 ? (
          <EmptyState title="No Datasets Generated" description="Configure a schema above to generate synthetic datasets." />
        ) : (
          <div className="divide-y divide-[#D3D0C7] border border-[#D3D0C7] bg-[#F1EEE7]">
            {datasets.map((d) => (
              <div key={d.id} className="flex items-center justify-between p-3 text-xs">
                <div>
                  <span className="font-mono font-semibold text-[#242724]">{d.name}</span>
                  <span className="ml-2 font-mono text-[11px] text-[#5B5E58]">
                    ({d.entity_type} // {d.record_count} records)
                  </span>
                </div>
                <StatusBadge status={d.validation_passed ? "passed" : "failed"} />
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export const FlakyTestsPage: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/ai/flaky-tests")
      .then((res) => setItems(res.data.items || []))
      .catch((err) => setError(formatApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <PageHeader
        section="08 / QUALITY INTELLIGENCE"
        title="Flaky Test Detection & Stability"
        subtitle="Requires >= 5 historical runs per test case before classifying flakiness"
      />
      {error && <ErrorAlert message={error} />}
      {loading ? (
        <LoadingBlock label="COMPUTING STABILITY TELEMETRY..." />
      ) : items.length === 0 ? (
        <EmptyState
          title="No Historical Test Data"
          description="Execute test suites across multiple runs to compute flakiness scores."
        />
      ) : (
        <div className="space-y-4">
          {items.map((t, idx) => (
            <Card key={idx}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D3D0C7] pb-2.5">
                <div>
                  <div className="font-mono text-sm font-semibold text-[#242724]">{t.test_name}</div>
                  <div className="font-mono text-[11px] text-[#5B5E58]">
                    Runs: {t.total_runs} // Failures: {t.failure_count} // Flakiness Score: {t.flakiness_score}/100
                  </div>
                </div>
                <StatusBadge status={t.classification} />
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 text-xs">
                <div className="border border-[#D3D0C7] bg-[#F1EEE7] p-3">
                  <div className="font-mono text-[11px] uppercase text-[#5B5E58] mb-1">Observed Causes</div>
                  <ul className="list-disc pl-4 text-[#242724] space-y-0.5">
                    {(t.possible_causes || []).map((c: string, i: number) => <li key={i}>{c}</li>)}
                  </ul>
                </div>
                <div className="border border-[#D3D0C7] bg-[#F1EEE7] p-3">
                  <div className="font-mono text-[11px] uppercase text-[#5B5E58] mb-1">Investigation Steps</div>
                  <ul className="list-disc pl-4 text-[#242724] space-y-0.5">
                    {(t.investigation_steps || []).map((s: string, i: number) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export const AnalyticsPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/analytics/productivity")
      .then((res) => setData(res.data))
      .catch((err) => setError(formatApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <PageHeader
        section="08 / PRODUCTIVITY METRICS"
        title="Engineering Quality & Velocity"
        subtitle="Computed exclusively from persisted test executions, code analyses, and deployments"
      />
      {error && <ErrorAlert message={error} />}
      {loading ? (
        <LoadingBlock label="AGGREGATING PRODUCTIVITY RECORDS..." />
      ) : data && (
        <div className="space-y-6">
          <div className="grid border border-[#242724] bg-[#FAF8F4] sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#D3D0C7]">
            <div className="p-4">
              <div className="font-mono text-[10px] uppercase text-[#5B5E58]">TOTAL EXECUTIONS</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#242724]">{data.total_executions}</div>
            </div>
            <div className="p-4">
              <div className="font-mono text-[10px] uppercase text-[#5B5E58]">OVERALL PASS RATE</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#617568]">
                {data.overall_pass_rate != null ? `${data.overall_pass_rate}%` : "N/A"}
              </div>
            </div>
            <div className="p-4">
              <div className="font-mono text-[10px] uppercase text-[#5B5E58]">AVG DURATION</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#242724]">{data.avg_execution_duration_sec}s</div>
            </div>
            <div className="p-4">
              <div className="font-mono text-[10px] uppercase text-[#5B5E58]">CODE ANALYSES</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#E66B36]">{data.code_analyses_completed}</div>
            </div>
          </div>

          <Card>
            <h3 className="mb-4 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
              Frequently Failing Modules
            </h3>
            {(data.frequently_failing_modules || []).length === 0 ? (
              <EmptyState title="Zero Failing Modules Recorded" description="All executed modules are currently passing." />
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.frequently_failing_modules}>
                    <CartesianGrid strokeDasharray="2 2" stroke="#D3D0C7" />
                    <XAxis dataKey="module" stroke="#5B5E58" fontSize={11} />
                    <YAxis stroke="#5B5E58" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FAF8F4",
                        borderColor: "#242724",
                        color: "#242724",
                        fontFamily: "IBM Plex Mono, monospace",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="failure_count" fill="#B84A3A" name="Failures" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
