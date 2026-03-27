"use client";

import { useQuery } from "@tanstack/react-query";
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { getAccountSummary } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const DIMENSIONS = [
  { key: "profitability", label: "Profitability" },
  { key: "win_rate", label: "Win Rate" },
  { key: "profit_factor", label: "Profit Factor" },
  { key: "risk_mgmt", label: "Risk Management" },
  { key: "experience", label: "Experience" },
  { key: "pos_control", label: "Position Control" },
  { key: "anti_bot", label: "Anti-Bot" },
  { key: "focus", label: "Focus" },
  { key: "close_disc", label: "Close Discipline" },
  { key: "capital", label: "Capital" },
] as const;

interface RadarChartProps {
  address: string;
}

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ value: number; name: string }>;
}

function CustomTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload || !payload.length) return null;

  return (
    <div className="bg-[#1A1A1A] border border-[#2D2D2D] rounded-lg p-3 shadow-lg">
      <p className="text-xs text-muted-foreground mb-1">{payload[0].name}</p>
      <p className="text-sm font-semibold text-blue-500">
        {payload[0].value.toFixed(1)} / 100
      </p>
    </div>
  );
}

export function ScoreRadarChart({ address }: RadarChartProps) {
  const { data: summary, isLoading, isError } = useQuery({
    queryKey: ["account", address, "summary"],
    queryFn: () => getAccountSummary(address),
    enabled: !!address,
  });

  const chartData = summary?.dimensions
    ? DIMENSIONS.map((dim) => ({
        dimension: dim.label,
        value: summary.dimensions[dim.key as keyof typeof summary.dimensions]?.score ?? 0,
        fullMark: 100,
      }))
    : [];

  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-muted-foreground font-normal text-xs uppercase tracking-wide">
          10-Dimensional Score
        </CardTitle>
        {summary?.score !== undefined && (
          <div className="text-2xl font-bold text-blue-500">
            {summary.score.toFixed(0)}
          </div>
        )}
      </CardHeader>
      <CardContent className="pt-0">
        {isLoading ? (
          <Skeleton className="h-[200px] w-full" />
        ) : isError ? (
          <div className="h-[200px] flex items-center justify-center text-muted-foreground text-sm">
            Failed to load score data
          </div>
        ) : chartData.length > 0 ? (
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={chartData} margin={{ top: 0, right: 20, bottom: 0, left: 20 }}>
                <PolarGrid stroke="#2D2D2D" />
                <PolarAngleAxis
                  dataKey="dimension"
                  tick={{ fill: "#9CA3AF", fontSize: 8 }}
                  tickLine={false}
                />
                <PolarRadiusAxis
                  angle={90}
                  domain={[0, 100]}
                  tick={{ fill: "#9CA3AF", fontSize: 8 }}
                  tickCount={5}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<CustomTooltip />} />
                <Radar
                  name="Score"
                  dataKey="value"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  fill="#3B82F6"
                  fillOpacity={0.2}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-[200px] flex items-center justify-center text-muted-foreground text-sm">
            No score data available
          </div>
        )}
      </CardContent>
    </Card>
  );
}
