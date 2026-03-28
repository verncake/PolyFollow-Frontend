"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { use, useDeferredValue, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  getAccountSummary,
  getAccountPositions,
  getAccountClosedPositions,
  getAccountActivity,
  getAccountStats,
  getSyncStatus,
  triggerManualSync,
  SyncStatus,
} from "@/lib/api";
import { ScoreRadarChart } from "@/components/profile/radar-chart";
import { PnlChart } from "@/components/profile/PnlChart";
import { formatTimeAgo } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Copy, Check, ChevronLeft, RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import { isAddress } from "ethers";

interface AddressPageProps {
  params: Promise<{ address: string }>;
}

export default function AddressPage({ params }: AddressPageProps) {
  const resolvedParams = use(params);
  const address = resolvedParams.address;

  // Validate Ethereum address format
  const isValidAddress = isAddress(address);

  const [copied, setCopied] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeSortBy, setActiveSortBy] = useState<string>("CURRENT");
  const [activeSearch, setActiveSearch] = useState("");
  const activeSearchDeferred = useDeferredValue(activeSearch);
  const [closedSortBy, setClosedSortBy] = useState<string>("TIMESTAMP");
  const [closedSearch, setClosedSearch] = useState("");
  const closedSearchDeferred = useDeferredValue(closedSearch);
  const queryClient = useQueryClient();

  // Sync loading state - must be declared before queries that use it
  const [showSyncLoader, setShowSyncLoader] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [manualSyncInProgress, setManualSyncInProgress] = useState(false);
  const [manualSyncPercent, setManualSyncPercent] = useState(0);
  const [lastManualSync, setLastManualSync] = useState<Date | null>(null);

  // Check if manual sync is allowed (15 min cooldown)
  const canManualSync = !manualSyncInProgress && (!lastManualSync || Date.now() - lastManualSync.getTime() > 15 * 60 * 1000);

  // Ref to store manual sync polling interval ID (to prevent memory leak)
  const manualSyncIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Cleanup manual sync interval on unmount
  useEffect(() => {
    return () => {
      if (manualSyncIntervalRef.current) {
        clearInterval(manualSyncIntervalRef.current);
      }
    };
  }, []);

  const handleManualSync = async () => {
    if (!canManualSync) return;
    setManualSyncInProgress(true);
    setManualSyncPercent(5);
    try {
      const result = await triggerManualSync(address);
      setLastManualSync(new Date());
      // Poll until complete
      manualSyncIntervalRef.current = setInterval(async () => {
        try {
          const status = await getSyncStatus(address);
          setManualSyncPercent(status.progress_percent);
          if (status.status === "completed" || status.status === "failed") {
            if (manualSyncIntervalRef.current) {
              clearInterval(manualSyncIntervalRef.current);
              manualSyncIntervalRef.current = null;
            }
            setManualSyncInProgress(false);
            setManualSyncPercent(0);
            // Don't invalidate queries - just wait for natural auto-refresh
            // This prevents the loading UI flash
          }
        } catch (e) {
          // Log error but continue polling - sync may recover on its own
          console.error('Sync status polling error:', e);
        }
      }, 3000);
    } catch (e) {
      setManualSyncInProgress(false);
      setManualSyncPercent(0);
    }
  };

  const {
    data: summary,
    isLoading: summaryLoading,
    isError: summaryError,
    refetch: refetchSummary,
  } = useQuery({
    queryKey: ["account", address, "summary"],
    queryFn: () => getAccountSummary(address),
    enabled: !!address,
    refetchInterval: 60000,
  });

  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useQuery({
    queryKey: ["account", address, "stats"],
    queryFn: () => getAccountStats(address),
    enabled: !!address && !showSyncLoader && (syncStatus?.status === "completed" || syncStatus?.status === "failed" || syncStatus === null),
    refetchInterval: 60000,
  });

  const {
    data: positions,
    isLoading: positionsLoading,
    refetch: refetchPositions,
  } = useQuery({
    queryKey: ["account", address, "positions", activeSortBy],
    queryFn: () => getAccountPositions(address, {
      status: "active",
      limit: 100,
      sort_by: activeSortBy as "RESOLVING" | "CASHPNL" | "PERCENTPNL" | "CURRENT" | "INITIAL" | "TITLE" | "TOKENS" | "PRICE" | "AVGPRICE",
    }),
    enabled: !!address && !showSyncLoader && (syncStatus?.status === "completed" || syncStatus?.status === "failed" || syncStatus === null),
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: 60000,
  });

  const {
    data: closedPositions,
    isLoading: closedLoading,
    refetch: refetchClosed,
  } = useQuery({
    queryKey: ["account", address, "closed-positions", closedSortBy],
    queryFn: () => getAccountClosedPositions(address, {
      sort_by: closedSortBy as "TIMESTAMP" | "REALIZEDPNL" | "AVGPRICE" | "TITLE",
    }),
    enabled: !!address && !showSyncLoader && (syncStatus?.status === "completed" || syncStatus?.status === "failed" || syncStatus === null),
    refetchInterval: 60000,
  });

  // Always fetch sync status to show last_updated (separate from manual sync tracking)
  const { data: syncStatusData } = useQuery({
    queryKey: ["account", address, "syncStatus"],
    queryFn: () => getSyncStatus(address),
    enabled: !!address,
    refetchInterval: (query) =>
      query.state.data?.status === "completed" || query.state.data?.status === "failed" ? false : 5000,
  });

  // Update syncStatus when we get new data (but don't overwrite manual sync state)
  useEffect(() => {
    if (syncStatusData && !manualSyncInProgress) {
      setSyncStatus(syncStatusData);
    }
  }, [syncStatusData, manualSyncInProgress]);

  const {
    data: activity,
    isLoading: activityLoading,
    refetch: refetchActivity,
  } = useQuery({
    queryKey: ["account", address, "activity"],
    queryFn: () => getAccountActivity(address, { limit: 100 }),
    enabled: !!address && !showSyncLoader && (syncStatus?.status === "completed" || syncStatus?.status === "failed" || syncStatus === null),
    refetchInterval: 60000,
  });

  const isLoading = summaryLoading;

  const pollSyncStatus = useCallback(async () => {
    try {
      const status = await getSyncStatus(address);
      setSyncStatus(status);
      // Stop polling only when status is "completed" AND data_quality is "full"
      if (status.status === "completed" || status.status === "failed") {
        // Sync finished - invalidate queries to refetch data
        queryClient.invalidateQueries({ queryKey: ["account", address] });
      }
    } catch (e) {
      // If sync-status endpoint doesn't exist yet, just hide loader
      setShowSyncLoader(false);
    }
  }, [address, queryClient]);

  // Check if we should stop showing the sync loader based on data_quality
  useEffect(() => {
    if (summary && syncStatus?.status === "completed") {
      // Sync is complete - hide loader regardless of data quality
      // (insufficient data is still a valid state, not an error)
      setShowSyncLoader(false);
    }
  }, [summary, syncStatus]);

  useEffect(() => {
    if (!showSyncLoader) return;

    // Poll every 3 seconds
    const interval = setInterval(pollSyncStatus, 3000);
    return () => clearInterval(interval);
  }, [showSyncLoader, pollSyncStatus]);

  // Check if sync is needed when summary or positions load
  useEffect(() => {
    if (summaryLoading || positionsLoading) return;

    // Check if sync is needed based on response
    // sync_needed: true flag or empty data indicates sync needed
    // But don't trigger if sync is already completed/failed
    const syncNeeded = ((summary)?.sync_needed === true ||
      (positions as any)?.sync_needed === true ||
      (summary?.score === 0 && (positions as any)?.count === 0)) &&
      syncStatus?.status !== "completed" && syncStatus?.status !== "failed";

    if (syncNeeded && !showSyncLoader) {
      setShowSyncLoader(true);
      // Start polling immediately
      pollSyncStatus();
    }
  }, [summary, positions, summaryLoading, positionsLoading, showSyncLoader, pollSyncStatus, syncStatus]);

  // Track scroll position for back to top button and hide scrollbar
  useEffect(() => {
    // Store original values for cleanup
    const originalScrollbarWidth = document.documentElement.style.scrollbarWidth;
    const originalMsOverflowStyle = (document.documentElement.style as unknown as Record<string, string>).msOverflowStyle;

    // Hide scrollbar
    document.documentElement.style.scrollbarWidth = 'none';
    (document.documentElement.style as unknown as Record<string, string>).msOverflowStyle = 'none';
    const style = document.createElement('style');
    style.textContent = '::-webkit-scrollbar { display: none !important; }';
    document.head.appendChild(style);

    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 400);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      document.head.removeChild(style);
      // Restore original scrollbar styles
      document.documentElement.style.scrollbarWidth = originalScrollbarWidth;
      (document.documentElement.style as unknown as Record<string, string>).msOverflowStyle = originalMsOverflowStyle || '';
    };
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const copyAddress = () => {
    navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatCurrency = (value: number | string | null) => {
    if (value === null || value === undefined) return "N/A";
    const num = typeof value === "string" ? parseFloat(value) : value;
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
    }).format(num);
  };

  const formatPercent = (value: string | number) => {
    const num = typeof value === "string" ? parseFloat(value) : value;
    return `${num.toFixed(1)}%`;
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border">
        <div className="container mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-3">
                <Link
                  href="/leaderboard"
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Back to Leaderboard
                </Link>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  setIsRefreshing(true);
                  try {
                    await Promise.all([
                      refetchSummary(),
                      refetchPositions(),
                      refetchClosed(),
                      refetchActivity(),
                      getAccountStats(address, true).then(freshStats => {
                        queryClient.setQueryData(["account", address, "stats"], freshStats);
                      }),
                    ]);
                  } catch (e) {
                    // ignore error
                  } finally {
                    setIsRefreshing(false);
                  }
                }}
                disabled={isLoading || isRefreshing}
                className="text-muted-foreground hover:text-foreground hover:cursor-pointer cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-6">
        {!isValidAddress ? (
          <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
            <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-red-500">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="8" x2="12" y2="12"></line>
              <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
            <div className="text-center space-y-2">
              <p className="text-lg font-medium text-foreground">Invalid Address</p>
              <p className="text-sm text-muted-foreground font-mono">{address}</p>
              <p className="text-sm text-muted-foreground">Please enter a valid Ethereum address (0x...)</p>
            </div>
            <Button variant="outline" onClick={() => window.location.href = '/leaderboard'}>
              Back to Leaderboard
            </Button>
          </div>
        ) : showSyncLoader || syncStatus?.status === "pending" || syncStatus?.status === "syncing" ? (
          <div className="flex flex-col items-center justify-center min-h-[400px] space-y-6">
            {/* Circular Spinner */}
            <svg
              className="animate-spin h-12 w-12 text-blue-500"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>

            {/* Loading Text */}
            <div className="text-center space-y-2">
              <p className="text-lg font-medium text-foreground">
                Analyzing data...
              </p>
              <p className="text-sm text-muted-foreground font-mono">
                {address}
              </p>
            </div>

            {/* Sync Status */}
            {syncStatus && (
              <div className="flex flex-col items-center space-y-2 text-sm">
                {/* Progress bar */}
                <div className="w-64 h-2 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 transition-all duration-300"
                    style={{ width: `${syncStatus.progress_percent}%` }}
                  />
                </div>

                {/* Status text */}
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${
                    syncStatus.status === "completed"
                      ? "bg-green-500"
                      : syncStatus.status === "failed"
                      ? "bg-red-500"
                      : "bg-blue-500 animate-pulse"
                  }`} />
                  <span className="text-foreground capitalize">
                    {syncStatus.status}
                  </span>
                  <span className="text-muted-foreground">
                    ({syncStatus.progress_percent}%)
                  </span>
                </div>

                {/* Estimated time remaining */}
                {syncStatus.estimated_seconds_remaining !== null && syncStatus.status !== "completed" && (
                  <p className="text-muted-foreground">
                    Estimated time remaining:{" "}
                    <span className="text-foreground">
                      {syncStatus.estimated_seconds_remaining > 60
                        ? `${Math.ceil(syncStatus.estimated_seconds_remaining / 60)} min`
                        : `${Math.ceil(syncStatus.estimated_seconds_remaining)} sec`}
                    </span>
                  </p>
                )}

                {/* Error message */}
                {syncStatus.error && (
                  <p className="text-red-500">
                    Error: {syncStatus.error}
                  </p>
                )}
              </div>
            )}
          </div>
        ) : isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-32 w-full" />
            <div className="grid grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          </div>
        ) : summary ? (
          <>
            {/* Last updated with sync button */}
            <div className="flex items-center gap-3 mb-2">
              <p className="text-xs text-muted-foreground">
                Last updated: {syncStatus?.last_updated ? formatTimeAgo(syncStatus.last_updated) : summary.last_updated ? formatTimeAgo(summary.last_updated) : "N/A"}
                {manualSyncInProgress && (
                  <span className="text-blue-500 ml-2 animate-pulse">
                    (Syncing... {manualSyncPercent}%)
                  </span>
                )}
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleManualSync}
                disabled={!canManualSync}
                className="text-xs h-6 px-2 hover:cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 mr-1 ${manualSyncInProgress ? "animate-spin" : ""}`} />
                {manualSyncInProgress ? "Syncing..." : "Sync"}
              </Button>
            </div>
            {/* Charts Row: Left (Profile Card + Stats Row) + Right (Radar) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
              {/* Left column */}
              <div className="lg:col-span-2 space-y-4">
                {/* Profile Card */}
                <Card className="p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <Badge
                          variant="secondary"
                          className="text-sm px-3 py-1 bg-primary/10 text-primary border-primary/20"
                        >
                          Score: {summary.score.toFixed(1)}
                        </Badge>
                        {summary.data_quality === "high" && (
                          <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                            High Quality
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-muted-foreground font-mono">
                          {address.slice(0, 6)}...{address.slice(-4)}
                        </span>
                        <button
                          onClick={copyAddress}
                          className="p-1 hover:bg-accent rounded transition-colors cursor-pointer"
                        >
                          {copied ? (
                            <Check className="h-3 w-3 text-[var(--color-green)]" />
                          ) : (
                            <Copy className="h-3 w-3 text-muted-foreground" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Win Rate</p>
                      <p className="text-lg font-semibold text-foreground">{formatPercent(summary.win_rate)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Prof Factor</p>
                      <p className="text-lg font-semibold text-foreground">{parseFloat(summary.profit_factor).toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Total P/L</p>
                      <p className={`text-lg font-semibold ${parseFloat(summary.total_pnl) >= 0 ? "text-[var(--color-green)]" : "text-[var(--color-red)]"}`}>
                        {formatCurrency(summary.total_pnl)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Rank</p>
                      <p className="text-lg font-semibold text-foreground">#{summary.dimensions?.capital?.raw ? Math.round(200 - summary.dimensions.capital.raw * 2) : "—"}</p>
                    </div>
                  </div>
                </Card>
                {/* Stats Row */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <Card className="p-4">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Portfolio Value</p>
                    <p className="text-lg font-semibold text-foreground">
                      {formatCurrency(stats?.total_value || 0)}
                      {summary && (
                        <span className={`ml-1 text-sm font-medium ${
                          parseFloat(summary.total_unrealized_pnl) >= 0 ? "text-green-500" : "text-red-500"
                        }`}>
                          ({parseFloat(summary.total_unrealized_pnl) >= 0 ? "+" : ""}{formatCurrency(summary.total_unrealized_pnl)})
                        </span>
                      )}
                    </p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">USDC.e Balance</p>
                    <p className="text-lg font-semibold text-foreground">{formatCurrency(stats?.usdc_e_balance ?? null)}</p>
                    <p className="text-xs text-muted-foreground mt-1">Polygon</p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Markets Traded</p>
                    <p className="text-lg font-semibold text-foreground">{stats?.markets_traded_count || 0}</p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Est. Avg Odds</p>
                    <p className="text-lg font-semibold text-foreground">{stats?.avg_odds ? `${stats.avg_odds}%` : '—'}</p>
                  </Card>
                </div>
              </div>
              {/* Right column: Radar chart */}
              <div>
                <ScoreRadarChart address={address} />
              </div>
            </div>

            {/* P/L Chart */}
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-foreground mb-3">P/L Over Time</h2>
              <PnlChart address={address} />
            </div>

            {/* Positions Tabs */}
            <Card className="overflow-hidden">
              <Tabs defaultValue="active" className="w-full">
                <div className="border-b border-border px-4 pt-4">
                  <TabsList className="bg-transparent h-auto p-0 gap-0 rounded-none border-b border-border">
                    <TabsTrigger
                      value="active"
                      className="px-4 py-3 text-sm font-medium text-muted-foreground hover:text-foreground hover:cursor-pointer data-[state=active]:text-foreground data-[state=active]:border-b-2 data-[state=active]:border-blue-500 data-[state=active]:shadow-none rounded-none bg-transparent border-b-2 border-transparent transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        Active
                        {positions && positions.count > 0 && (
                          <span className="ml-1 text-xs px-1.5 py-0.5 bg-blue-500/20 text-blue-500 rounded-full">{positions.count}</span>
                        )}
                      </span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="closed"
                      className="px-4 py-3 text-sm font-medium text-muted-foreground hover:text-foreground hover:cursor-pointer data-[state=active]:text-foreground data-[state=active]:border-b-2 data-[state=active]:border-blue-500 data-[state=active]:shadow-none rounded-none bg-transparent border-b-2 border-transparent transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        Closed
                        {closedPositions && closedPositions.count > 0 && (
                          <span className="ml-1 text-xs px-1.5 py-0.5 bg-muted text-muted-foreground rounded-full">{closedPositions.count}</span>
                        )}
                      </span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="activity"
                      className="px-4 py-3 text-sm font-medium text-muted-foreground hover:text-foreground hover:cursor-pointer data-[state=active]:text-foreground data-[state=active]:border-b-2 data-[state=active]:border-blue-500 data-[state=active]:shadow-none rounded-none bg-transparent border-b-2 border-transparent transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        Activity
                        {activity && activity.count > 0 && (
                          <span className="ml-1 text-xs px-1.5 py-0.5 bg-muted text-muted-foreground rounded-full">{activity.count}</span>
                        )}
                      </span>
                    </TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="active" className="p-6 m-0 focus-visible:outline-none focus-visible:ring-0">
                    {/* Search and Sort Controls */}
                    <div className="flex items-center gap-3 mb-4">
                      <div className="relative flex-1 max-w-sm">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Search positions..."
                          value={activeSearch}
                          onChange={(e) => setActiveSearch(e.target.value)}
                          className="pl-9"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <Select value={activeSortBy} onValueChange={(v) => { setActiveSortBy(v); }}>
                          <SelectTrigger className="w-[160px] cursor-pointer">
                            <div className="flex items-center gap-1">
                              <svg xmlns="http://www.w3.org/2000/svg" width="12px" height="12px" viewBox="0 0 12 12" className="text-muted-foreground"><line x1="8.75" y1="11" x2="8.75" y2="4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></line><polyline points="6.25 8.75 8.75 11.25 11.25 8.75" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></polyline><line x1="1" y1="1.25" x2="11" y2="1.25" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></line><line x1="1" y1="4.75" x2="3.75" y2="4.75" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></line><line x1="1" y1="8.25" x2="3.75" y2="8.25" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></line></svg>
                              <SelectValue placeholder="Sort by" />
                            </div>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="CURRENT">Value</SelectItem>
                            <SelectItem value="RESOLVING">Traded</SelectItem>
                            <SelectItem value="CASHPNL">Profit/Loss $</SelectItem>
                            <SelectItem value="PERCENTPNL">Profit/Loss %</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    {positionsLoading ? (
                      <div className="space-y-2">
                        {Array.from({ length: 3 }).map((_, i) => (
                          <Skeleton key={i} className="h-12 w-full" />
                        ))}
                      </div>
                    ) : positions && positions.positions.length > 0 && positions.count <= 100 ? (
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs text-muted-foreground uppercase tracking-wider border-b border-border">
                            <th className="pb-3 font-medium">Market</th>
                            <th className="pb-3 font-medium text-right">
                              AVG ↕
                            </th>
                            <th className="pb-3 font-medium text-right">Current</th>
                            <th className="pb-3 font-medium text-right">
                              Value ↕
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {positions.positions
                            .filter((pos) =>
                              !activeSearchDeferred ||
                              (pos.title || "").toLowerCase().includes(activeSearchDeferred.toLowerCase())
                            )
                            .map((pos, i) => {
                            const isPendingRedeem = pos.market_status === "pending_redeem" || pos.status === "pending_redeem";
                            return (
                            <tr key={i} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                              <td className="py-3">
                                <div className="flex items-center gap-3">
                                  {pos.icon ? (
                                    <img
                                      src={pos.icon}
                                      alt=""
                                      className="w-10 h-10 rounded flex-shrink-0"
                                      onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                    />
                                  ) : null}
                                  <div className="min-w-0">
                                    <div className="text-foreground truncate" title={pos.title}>
                                      {pos.title || "Unknown"}
                                    </div>
                                    <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2">
                                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-semibold ${
                                        pos.outcome === "Yes" ? "bg-[var(--color-tag-green-bg)] text-[var(--color-tag-green)]" : "bg-[var(--color-tag-red-bg)] text-[var(--color-tag-red)]"
                                      }`}>
                                        <span>{pos.outcome}</span>
                                        <span>{(pos.avgPrice ? (pos.avgPrice * 100).toFixed(1) : "—") + "¢"}</span>
                                      </span>
                                      <span>{(pos.size || 0).toFixed(1)} shares</span>
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 text-right text-foreground">
                                {pos.avgPrice ? `${(pos.avgPrice * 100).toFixed(1)}¢` : "—"}
                              </td>
                              <td className="py-3 text-right text-foreground">
                                {pos.curPrice != null ? `${(pos.curPrice * 100).toLocaleString("en-US", { minimumFractionDigits: pos.curPrice === 0 ? 0 : 1, maximumFractionDigits: 1 })}¢` : "—"}
                              </td>
                              <td className={`py-3 text-right relative ${
                                parseFloat(String(pos.cashPnl || "0")) >= 0 ? "text-[var(--color-green)]" : "text-[var(--color-red)]"
                              }`}>
                                <div className="text-foreground">{pos.currentValue != null ? formatCurrency(pos.currentValue) : "—"}</div>
                                <div className="text-xs">
                                  {pos.cashPnl != null ? (
                                    <span>
                                      {parseFloat(String(pos.cashPnl)) >= 0 ? "+" : ""}{formatCurrency(pos.cashPnl)} ({pos.percentPnl?.toFixed(1) || "0"}%)
                                    </span>
                                  ) : "—"}
                                </div>
                                {isPendingRedeem && (
                                  <span className="absolute top-[10px] -right-[6px] w-2 h-2 rounded-full group" style={{ backgroundColor: "var(--color-pending)" }}>
                                    <span className="absolute right-[12px] top-1/2 -translate-y-1/2 px-2 py-1 bg-black/80 backdrop-blur-sm rounded text-xs text-white whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                                      Pending Redeem
                                    </span>
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        </tbody>
                      </table>
                    ) : (
                      <p className="text-muted-foreground text-sm text-center py-8">No active positions</p>
                    )}
                  </TabsContent>

                  <TabsContent value="closed" className="p-6 m-0 focus-visible:outline-none focus-visible:ring-0">
                    {/* Search and Sort Controls */}
                    <div className="flex items-center gap-3 mb-4">
                      <div className="relative flex-1 max-w-sm">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Search positions..."
                          value={closedSearch}
                          onChange={(e) => setClosedSearch(e.target.value)}
                          className="pl-9"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <Select value={closedSortBy} onValueChange={setClosedSortBy}>
                          <SelectTrigger className="w-[160px] cursor-pointer">
                            <div className="flex items-center gap-1">
                              <svg xmlns="http://www.w3.org/2000/svg" width="12px" height="12px" viewBox="0 0 12 12" className="text-muted-foreground"><line x1="8.75" y1="11" x2="8.75" y2="4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></line><polyline points="6.25 8.75 8.75 11.25 11.25 8.75" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></polyline><line x1="1" y1="1.25" x2="11" y2="1.25" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></line><line x1="1" y1="4.75" x2="3.75" y2="4.75" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></line><line x1="1" y1="8.25" x2="3.75" y2="8.25" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></line></svg>
                              <SelectValue placeholder="Sort by" />
                            </div>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="TIMESTAMP">Date</SelectItem>
                            <SelectItem value="REALIZEDPNL">Profit/Loss</SelectItem>
                            <SelectItem value="AVGPRICE">Average Price</SelectItem>
                            <SelectItem value="TITLE">Alphabetically</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    {closedLoading ? (
                      <div className="space-y-2">
                        {Array.from({ length: 3 }).map((_, i) => (
                          <Skeleton key={i} className="h-12 w-full" />
                        ))}
                      </div>
                    ) : closedPositions && closedPositions.positions.length > 0 ? (
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs text-muted-foreground uppercase tracking-wider border-b border-border">
                            <th className="pb-3 font-medium">Result</th>
                            <th className="pb-3 font-medium">Market</th>
                            <th className="pb-3 font-medium text-right">
                              Total Traded ↕
                            </th>
                            <th className="pb-3 font-medium text-right">
                              AMOUNT WON ↕
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {closedPositions.positions
                            .filter((pos) =>
                              pos.status !== "pending_redeem" &&
                              (!closedSearchDeferred ||
                              (pos.title || "").toLowerCase().includes(closedSearchDeferred.toLowerCase()))
                            )
                            .map((pos, i) => {
                            const isWon = (pos.realizedPnl || 0) > 0;
                            return (
                            <tr key={i} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                              <td className="py-3">
                                <span className={`inline-flex items-center gap-1.5 ${isWon ? "text-[var(--color-green)]" : "text-[var(--color-red)]"}`}>
                                  {isWon ? (
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16px" height="16px" viewBox="0 0 18 18" className={isWon ? "text-[var(--color-green)]" : "text-[var(--color-red)]"}>
                                      <path d="M9,1C4.589,1,1,4.589,1,9s3.589,8,8,8,8-3.589,8-8S13.411,1,9,1Zm3.843,5.708l-4.25,5.5c-.136,.176-.343,.283-.565,.291-.01,0-.019,0-.028,0-.212,0-.415-.09-.558-.248l-2.25-2.5c-.277-.308-.252-.782,.056-1.06,.309-.276,.781-.252,1.06,.056l1.648,1.832,3.701-4.789c.253-.328,.725-.388,1.052-.135,.328,.253,.388,.724,.135,1.052Z" fill="currentColor"/>
                                    </svg>
                                  ) : (
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16px" height="16px" viewBox="0 0 18 18" className="text-[var(--color-red)]">
                                      <path d="M9,1C4.589,1,1,4.589,1,9s3.589,8,8,8,8-3.589,8-8S13.411,1,9,1Zm3.28,10.22c.293,.293,.293,.768,0,1.061-.146,.146-.338,.22-.53,.22s-.384-.073-.53-.22l-2.22-2.22-2.22,2.22c-.146,.146-.338,.22-.53,.22s-.384-.073-.53-.22c-.293-.293-.293-.768,0-1.061l2.22-2.22-2.22-2.22c-.293-.293-.293-.768,0-1.061s.768-.293,1.061,0l2.22,2.22l2.22-2.22c.293-.293,.768-.293,1.061,0s.293,.768,0,1.061l-2.22,2.22,2.22,2.22Z" fill="currentColor"/>
                                    </svg>
                                  )}
                                  <span className="text-sm font-medium">{isWon ? "Won" : "Lost"}</span>
                                </span>
                              </td>
                              <td className="py-3">
                                <div className="flex items-center gap-3">
                                  {pos.icon ? (
                                    <img
                                      src={pos.icon}
                                      alt=""
                                      className="w-10 h-10 rounded flex-shrink-0"
                                      onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                    />
                                  ) : null}
                                  <div className="min-w-0">
                                    <div className="text-foreground truncate" title={pos.title}>
                                      {pos.title || "Unknown"}
                                    </div>
                                    <div className="text-xs text-muted-foreground mt-0.5">
                                      {pos.totalBought || 0} {pos.outcome} at {(pos.avgPrice ? (pos.avgPrice * 100).toFixed(1) : "—") + "¢"}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 text-right text-foreground">
                                {pos.avgPrice && pos.totalBought ? formatCurrency(pos.avgPrice * pos.totalBought) : "—"}
                              </td>
                              <td className={`py-3 text-right ${
                                parseFloat(String(pos.realizedPnl || "0")) >= 0 ? "text-[var(--color-green)]" : "text-[var(--color-red)]"
                              }`}>
                                <div className="text-foreground">
                                  {(pos.avgPrice != null && pos.totalBought != null && pos.realizedPnl != null) ? formatCurrency((pos.avgPrice * pos.totalBought) + pos.realizedPnl) : "—"}
                                </div>
                                <div className="text-xs">
                                  {pos.realizedPnl != null && pos.avgPrice != null && pos.totalBought && pos.avgPrice > 0 && pos.totalBought > 0 ? (
                                    <span>
                                      {pos.realizedPnl >= 0 ? "+" : ""}{formatCurrency(pos.realizedPnl)} ({((pos.realizedPnl / (pos.avgPrice * pos.totalBought)) * 100).toFixed(1)}%)
                                    </span>
                                  ) : "—"}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        </tbody>
                      </table>
                    ) : (
                      <p className="text-muted-foreground text-sm text-center py-8">No closed positions</p>
                    )}
                  </TabsContent>

                  <TabsContent value="activity" className="p-6 m-0 focus-visible:outline-none focus-visible:ring-0">
                    {activityLoading ? (
                      <div className="space-y-2">
                        {Array.from({ length: 3 }).map((_, i) => (
                          <Skeleton key={i} className="h-12 w-full" />
                        ))}
                      </div>
                    ) : activity && activity.activity.length > 0 ? (
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs text-muted-foreground uppercase tracking-wider border-b border-border">
                            <th className="pb-3 font-medium">Type</th>
                            <th className="pb-3 font-medium">Market</th>
                            <th className="pb-3 font-medium text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activity.activity.map((item, i) => (
                            <tr key={i} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                              <td className="py-3 text-foreground">
                                {item.side === "BUY" ? "Buy" : item.side === "SELL" ? "Sell" : "Redeem"}
                              </td>
                              <td className="py-3">
                                <div className="flex items-center gap-3">
                                  {item.icon ? (
                                    <img
                                      src={item.icon}
                                      alt=""
                                      className="w-10 h-10 rounded flex-shrink-0"
                                      onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                    />
                                  ) : null}
                                  <div className="min-w-0">
                                    <div className="text-foreground truncate" title={item.title}>
                                      {item.title || "Unknown"}
                                    </div>
                                    {item.side === "BUY" || item.side === "SELL" ? (
                                      <div className="text-xs text-muted-foreground mt-0.5">
                                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-semibold ${
                                          item.outcome === "Yes" ? "bg-[var(--color-tag-green-bg)] text-[var(--color-tag-green)]" : "bg-[var(--color-tag-red-bg)] text-[var(--color-tag-red)]"
                                        }`}>
                                          {item.outcome || "—"} {(item.price ? (item.price * 100).toFixed(0) : "—") + "¢"}
                                        </span>
                                        <span className="ml-2">{(item.size || 0).toFixed(1)} shares</span>
                                      </div>
                                    ) : (
                                      <div className="text-xs text-muted-foreground mt-0.5">
                                        {(item.size || 0).toFixed(1)} shares
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 text-right">
                                <div className="text-foreground">{item.usdcSize != null ? formatCurrency(item.usdcSize) : "—"}</div>
                                <div className="text-xs text-muted-foreground">
                                  {item.timestamp ? formatTimeAgo(Number(item.timestamp) * 1000) : "—"}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p className="text-muted-foreground text-sm text-center py-8">No activity</p>
                    )}
                  </TabsContent>
              </Tabs>
            </Card>
          </>
        ) : null}
      </main>

      {/* Back to Top Button */}
      {showBackToTop && (
        <button
          onClick={scrollToTop}
          className="fixed bottom-6 right-6 w-10 h-10 bg-blue-500 hover:bg-blue-600 text-white rounded-full shadow-lg flex items-center justify-center transition-opacity z-50 cursor-pointer"
          style={{ opacity: showBackToTop ? 1 : 0 }}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 12 12">
            <line x1="6" y1="11" x2="6" y2="1.25" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
            <polyline points="9.25 4.25 6 1 2.75 4.25" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
          </svg>
        </button>
      )}
    </div>
  );
}
