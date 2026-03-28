"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { getPnLHistory, PnLHistoryDataPoint } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";

const TIMEFRAMES = [
  { label: "1D", value: "1d" },
  { label: "1W", value: "1w" },
  { label: "1M", value: "1m" },
  { label: "6M", value: "6m" },
  { label: "1Y", value: "1y" },
  { label: "ALL", value: "all" },
] as const;

type TimeframeValue = (typeof TIMEFRAMES)[number]["value"];

interface PnLChartProps {
  address: string;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

function formatTimestamp(timestamp: string): string {
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) {
    return 'Invalid date';
  }
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).replace(',', '');
}

export function PnLChart({ address }: PnLChartProps) {
  const [timeframe, setTimeframe] = useState<TimeframeValue>("1w");
  const [activePoint, setActivePoint] = useState<PnLHistoryDataPoint | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["pnl", "history", address, timeframe],
    queryFn: () => getPnLHistory(address, timeframe),
    enabled: !!address,
    staleTime: 5 * 60 * 1000,
  });

  const chartData = data?.data ?? [];

  // Use active point PnL if hovering, otherwise use current_pnl
  const displayPnl = activePoint ? activePoint.pnl : data?.current_pnl ?? 0;
  const isPositive = displayPnl >= 0;

  return (
    <Card>
      <CardContent className="pt-4 pb-0">
        {/* Top section: P/L display + Timeframe selector */}
        <div className="flex items-center justify-between mb-4">
          {/* Left: P/L data */}
          <div className="flex items-center gap-6">
            {isLoading ? (
              <Skeleton className="h-8 w-32" />
            ) : (
              <div>
                <p className={`text-2xl font-semibold ${
                  isPositive ? "text-emerald-400" : "text-red-400"
                }`}>
                  {isPositive ? "+" : ""}{formatCurrency(displayPnl)}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {activePoint
                    ? formatTimestamp(activePoint.timestamp)
                    : `Past ${TIMEFRAMES.find((t) => t.value === timeframe)?.label ?? timeframe.toUpperCase()}`}
                </p>
              </div>
            )}
          </div>

          {/* Right: Timeframe selector */}
          <div className="flex items-center gap-1">
            {TIMEFRAMES.map((tf) => (
              <Button
                key={tf.value}
                variant={timeframe === tf.value ? "default" : "ghost"}
                size="sm"
                className={`h-7 px-2 text-xs ${
                  timeframe === tf.value
                    ? "bg-blue-500 hover:bg-blue-600 text-white"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                onClick={() => setTimeframe(tf.value)}
              >
                {tf.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Bottom section: AreaChart without axes */}
        <div
          className="h-[120px] w-full"
          onMouseMove={(e) => {
            const chartArea = e.currentTarget.querySelector('.recharts-wrapper');
            if (!chartArea) return;

            const rect = e.currentTarget.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            // Find data point based on mouse position
            const chartWidth = rect.width - 10; // account for margins
            const index = Math.floor((x / chartWidth) * chartData.length);
            const clampedIndex = Math.max(0, Math.min(index, chartData.length - 1));
            const point = chartData[clampedIndex];

            if (point) {
              setActivePoint(point);
            }
          }}
          onMouseLeave={() => setActivePoint(null)}
        >
          {isLoading ? (
            <Skeleton className="h-full w-full" />
          ) : isError ? (
            <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
              Failed to load P/L data
            </div>
          ) : chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
              >
                <XAxis hide />
                <YAxis hide />
                <Tooltip
                  content={() => null}
                  cursor={{ stroke: "#3B82F6", strokeWidth: 1 }}
                />
                <Area
                  type="monotone"
                  dataKey="pnl"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  fill="#3B82F6"
                  fillOpacity={0.2}
                  dot={false}
                  activeDot={{ r: 4, fill: "#3B82F6", stroke: "#fff", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
              No P/L data available for this period
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
