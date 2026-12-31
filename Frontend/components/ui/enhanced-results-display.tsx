"use client";

import { useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { SEVERITIES, SEVERITY_BADGE, SEVERITY_LABEL } from "@/lib/severity";
import { cn } from "@/lib/utils";
import { ChevronDown, Search } from "lucide-react";

export interface Finding {
  id: string;
  type: string;
  severity: "critical" | "high" | "medium" | "low";
  confidence: number;
  title: string;
  description: string;
  category: "secrets" | "files" | "headers" | "owasp" | "misconfig";
  location: {
    file?: string;
    line?: number;
    url?: string;
  };
  evidence: {
    pattern?: string;
    value?: string;
    context?: string;
  };
  remediation?: {
    steps: string[];
    references: string[];
  };
}

export interface ScanResultCategory {
  category: "secrets" | "files" | "headers" | "owasp" | "misconfig";
  findings: Finding[];
  summary: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
}

interface EnhancedResultsDisplayProps {
  results: ScanResultCategory[];
  isLoading?: boolean;
}

type SortOption = "severity" | "confidence" | "title";
type FilterOption = "all" | "urgent" | "critical" | "high" | "medium" | "low";

/** Shows enough of a secret to recognise it, without printing the whole thing. */
export function maskEvidence({ category, evidence }: Finding) {
  const value = evidence?.value ?? evidence?.pattern ?? "";
  if (["files", "headers"].includes(category)) return value;
  if (/[<>=]/.test(value) && value.includes(" ")) return value;
  const shown = Math.min(12, Math.floor(value.length / 3));
  return value.slice(0, shown) + "•".repeat(Math.min(16, value.length - shown));
}

export function EnhancedResultsDisplay({
  results,
  isLoading = false,
}: EnhancedResultsDisplayProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [severityFilter, setSeverityFilter] = useState<FilterOption>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortOption>("severity");
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set());

  // Flatten all findings from all categories
  const allFindings = useMemo(() => {
    return results.flatMap((category) =>
      category.findings.map((finding) => ({
        ...finding,
        categoryName: category.category,
      }))
    );
  }, [results]);

  // Filter and sort findings
  const filteredAndSortedFindings = useMemo(() => {
    let filtered = allFindings;

    // Apply search filter
    if (searchTerm) {
      filtered = filtered.filter(
        (finding) =>
          finding.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
          finding.description
            .toLowerCase()
            .includes(searchTerm.toLowerCase()) ||
          finding.type.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Apply severity filter
    if (severityFilter !== "all") {
      filtered = filtered.filter(
        ({ severity }) =>
          severity === severityFilter ||
          (severityFilter === "urgent" && (severity === "critical" || severity === "high"))
      );
    }

    // Apply category filter
    if (categoryFilter !== "all") {
      filtered = filtered.filter(
        (finding) => finding.category === categoryFilter
      );
    }

    // Sort findings
    filtered = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "severity":
          const severityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
          return severityOrder[b.severity] - severityOrder[a.severity];
        case "confidence":
          return b.confidence - a.confidence;
        case "title":
          return a.title.localeCompare(b.title);
        default:
          return 0;
      }
    });

    return filtered;
  }, [
    allFindings,
    searchTerm,
    severityFilter,
    categoryFilter,
    sortBy,
  ]);

  // Group filtered findings by category for display
  const groupedFindings = useMemo(() => {
    const groups: Record<string, Finding[]> = {};
    filteredAndSortedFindings.forEach((finding) => {
      if (!groups[finding.category]) {
        groups[finding.category] = [];
      }
      groups[finding.category].push(finding);
    });
    return groups;
  }, [filteredAndSortedFindings]);

  const toggleCategory = (category: string) => {
    setCollapsedCategories((prev) => {
      const next = new Set(prev);
      if (!next.delete(category)) next.add(category);
      return next;
    });
  };

  if (isLoading) {
    return (
      <div className="animate-pulse space-y-3" aria-label="Loading findings">
        <div className="h-8 w-1/4 rounded bg-muted" />
        <div className="h-4 rounded bg-muted" />
        <div className="h-4 w-5/6 rounded bg-muted" />
      </div>
    );
  }

  return (
    <section aria-labelledby="findings-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="findings-heading" className="text-2xl font-semibold tracking-tight">
          Findings
        </h2>
        <p className="text-sm tabular-nums text-muted-foreground">
          {filteredAndSortedFindings.length} of {allFindings.length} findings
        </p>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Search findings"
            placeholder="Search findings..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-11 bg-card pl-10"
          />
        </div>
        <Select value={severityFilter} onValueChange={(value: FilterOption) => setSeverityFilter(value)}>
          <SelectTrigger aria-label="Severity" className="h-11 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All severities</SelectItem>
            <SelectItem value="urgent">Critical and high</SelectItem>
            {SEVERITIES.map((severity) => (
              <SelectItem key={severity} value={severity}>
                {SEVERITY_LABEL[severity]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger aria-label="Category" className="h-11 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {Object.entries(CATEGORY_TITLE).map(([category, title]) => (
              <SelectItem key={category} value={category}>
                {title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sortBy} onValueChange={(value: SortOption) => setSortBy(value)}>
          <SelectTrigger aria-label="Sort by" className="h-11 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="severity">Sort by severity</SelectItem>
            <SelectItem value="confidence">Sort by confidence</SelectItem>
            <SelectItem value="title">Sort by name</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="mt-6 space-y-6">
        {Object.entries(groupedFindings).map(([category, findings]) => {
          const open = !collapsedCategories.has(category);
          return (
            <Collapsible
              key={category}
              open={open}
              onOpenChange={() => toggleCategory(category)}
              className="overflow-hidden rounded-xl border bg-card"
            >
              <CollapsibleTrigger className="flex min-h-14 w-full items-center justify-between gap-4 px-5 text-left hover:bg-muted">
                <h3 className="text-lg font-semibold">{CATEGORY_TITLE[category] ?? category}</h3>
                <span className="flex items-center gap-2 text-sm tabular-nums text-muted-foreground">
                  {findings.length}
                  <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden />
                </span>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="divide-y border-t">
                  {findings.map((finding) => (
                    <li key={finding.id} className="grid gap-x-5 gap-y-2 px-5 py-4 sm:grid-cols-[5rem_minmax(0,1fr)]">
                      <span
                        className={cn(
                          "h-fit w-fit rounded-md px-2 py-1 text-xs font-semibold",
                          SEVERITY_BADGE[finding.severity]
                        )}
                      >
                        {SEVERITY_LABEL[finding.severity]}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                          <h4 className="font-semibold">{finding.title}</h4>
                          <span className="text-sm tabular-nums text-muted-foreground">
                            {Math.round(finding.confidence * 100)}% sure
                          </span>
                        </div>
                        {!finding.description.endsWith(finding.title) && (
                          <p className="mt-1 text-sm text-muted-foreground">{finding.description}</p>
                        )}
                        {finding.evidence?.pattern && (
                          <code className="mt-2 block w-fit max-w-full break-all rounded-md bg-foreground px-3 py-1.5 font-mono text-sm text-background">
                            {maskEvidence(finding)}
                          </code>
                        )}
                        {(finding.location.file || finding.location.url) && (
                          <p className="mt-2 break-all font-mono text-xs text-muted-foreground">
                            {finding.location.file || finding.location.url}
                            {finding.location.line ? `:${finding.location.line}` : ""}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          );
        })}
      </div>

      {filteredAndSortedFindings.length === 0 && (
        <p className="mt-6 rounded-xl border bg-card px-5 py-10 text-center text-muted-foreground">
          {allFindings.length === 0
            ? "This scan found no problems."
            : "No findings match your filters"}
        </p>
      )}
    </section>
  );
}

const CATEGORY_TITLE: Record<string, string> = {
  secrets: "Keys and passwords",
  files: "Exposed files",
  headers: "Security headers",
  owasp: "Risky code",
  misconfig: "Configuration",
};
