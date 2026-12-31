"use client";

import { Button } from "@/components/ui/button";
import {
  EnhancedResultsDisplay,
  maskEvidence,
  type Finding,
  type ScanResultCategory,
} from "@/components/ui/enhanced-results-display";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Download } from "lucide-react";
import { SEVERITIES, SEVERITY_FILL, SEVERITY_LABEL, type Severity } from "@/lib/severity";
import { cn } from "@/lib/utils";
import { runScan } from "@/lib/scan-client";
import { useAuth } from "@/hooks/use-auth";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useEffect } from "react";
import {
  normalizeScanData,
  extractAllFindings,
  convertToLegacyFormat,
  type EnhancedScanData,
} from "@/lib/scan-utils";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

type ScanResult = {
  issue: string;
  matches?: string[]; // just an array of strings
  severity: string;
  file?: string;
};

type ScanData = {
  results: ScanResult[];
  status?: string;
  progress?: {
    current: number;
    total: number;
    phases?: Array<{
      type: string;
      status: string;
      progress: number;
    }>;
  };
  filesScanned?: number;
  filesSkipped?: number;
  jsFilesFound?: number;
  jsFilesScanned?: number;
  scanType?: string;
  timestamp?: string;
};

// Transform legacy scan data to enhanced format
function transformScanDataToEnhanced(scanData: any): ScanResultCategory[] {
  const normalizedData = normalizeScanData(scanData);

  // Map categories to the expected enum values
  return normalizedData.results.categories.map((category: any) => ({
    ...category,
    category: mapCategoryToEnum(category.category),
    findings: category.findings.map((finding: Finding) => ({
      ...finding,
      category: mapCategoryToEnum(finding.category || category.category),
    })),
  }));
}

// Helper function to map category strings to the expected enum values
function mapCategoryToEnum(
  category: string
): "secrets" | "files" | "headers" | "owasp" | "misconfig" {
  switch (category.toLowerCase()) {
    case "secrets":
    case "secret":
      return "secrets";
    case "files":
    case "file":
    case "exposed files":
      return "files";
    case "headers":
    case "header":
    case "security headers":
      return "headers";
    case "owasp":
    case "vulnerabilities":
    case "vulnerability":
      return "owasp";
    case "misconfig":
    case "misconfiguration":
    case "configuration":
      return "misconfig";
    default:
      return "misconfig"; // Default fallback
  }
}

/** Scanned text ends up in the PDF's HTML, so it must never be read as markup. */
const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function ScanResultsContent() {
  const searchParams = useSearchParams();
  const scannedUrl = searchParams.get("url") || searchParams.get("repositoryUrl") || "";
  const scanId = searchParams.get("scanId");
  const scanLabel =
    { deep: "Deep scan", repository: "Repository scan" }[
      searchParams.get("scanType") ?? ""
    ] ?? "Quick scan";
  const [scanData, setScanData] = useState<ScanData>({ results: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const { user, isLoading: authLoading } = useAuth();
  const [explainLoading, setExplainLoading] = useState(false);
  const [guideLoading, setGuideLoading] = useState(false);
  const [explainText, setExplainText] = useState<string | null>(null);
  const [guideText, setGuideText] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!scanId) {
      setError("No scan ID provided");
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    runScan(scanId, setScanData, controller.signal)
      .then(setScanData)
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [scanId]);

  useEffect(() => {
    // Wait for the final results, so the AI is called once per scan.
    if (isLoading || !scanData?.results) return;

    const generateAiSummary = async () => {
      setAiLoading(true);
      setAiError(null);

      try {
        // console.log("Requesting AI summary for scan data:", scanData); // Removed for production

        const response = await fetch("/api/summary", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ summary: scanData }),
        });

        // console.log("AI summary response status:", response.status); // Removed for production

        if (!response.ok) {
          const errorText = await response.text();
          console.error("AI summary error response:", errorText);
          throw new Error(
            `Failed to generate AI summary: ${response.status} - ${errorText}`
          );
        }

        const data = await response.json();
        // console.log("AI summary response data:", data); // Removed for production

        if (data.error) {
          throw new Error(data.error);
        }

        setAiSummary(data.summary);
      } catch (err) {
        console.error("AI Summary Error:", err);
        setAiError(
          err instanceof Error ? err.message : "Failed to generate summary"
        );
        // Fallback to basic summary using normalized data
        const normalizedData = normalizeScanData(scanData);
        const allFindings = extractAllFindings(normalizedData);
        const totalIssues = allFindings.length;
        const criticalIssues = allFindings.filter(
          (f: any) => f.severity === "critical"
        ).length;
        const highIssues = allFindings.filter(
          (f: any) => f.severity === "high"
        ).length;

        let fallbackSummary = `Security Analysis Summary:\n\n`;
        if (criticalIssues > 0) {
          fallbackSummary += `Found ${criticalIssues} critical security issue${
            criticalIssues > 1 ? "s" : ""
          } requiring immediate attention.\n\n`;
        }
        if (highIssues > 0) {
          fallbackSummary += `Found ${highIssues} high-risk vulnerabilit${
            highIssues > 1 ? "ies" : "y"
          }.\n\n`;
        }
        fallbackSummary += `Address critical and high-severity issues first.`;
        setAiSummary(fallbackSummary);
      } finally {
        setAiLoading(false);
      }
    };

    generateAiSummary();
  }, [scanData, isLoading]);

  const callExplain = async () => {
    if (!user) {
      setActionError("Please log in to use Explain.");
      return;
    }
    setActionError(null);
    setExplainLoading(true);
    try {
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary: scanData }),
      });
      const data = await res.json();
      setExplainText(data.text || "No explanation available.");
    } catch (e: any) {
      setExplainText("Unable to generate explanation right now.");
    } finally {
      setExplainLoading(false);
    }
  };

  const callGuide = async () => {
    if (!user) {
      setActionError("Please log in to use the Guide.");
      return;
    }
    setActionError(null);
    setGuideLoading(true);
    try {
      const res = await fetch("/api/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary: scanData }),
      });
      const data = await res.json();
      setGuideText(data.text || "No guide available.");
    } catch (e: any) {
      setGuideText("Unable to generate a guide right now.");
    } finally {
      setGuideLoading(false);
    }
  };

  const generatePDF = async () => {
    try {
      // Create a temporary div to render the report content
      const reportDiv = document.createElement("div");
      reportDiv.style.position = "absolute";
      reportDiv.style.left = "-9999px";
      reportDiv.style.top = "0";
      reportDiv.style.width = "800px";
      reportDiv.style.padding = "20px";
      reportDiv.style.fontFamily = "Arial, sans-serif";
      reportDiv.style.fontSize = "12px";
      reportDiv.style.backgroundColor = "white";
      reportDiv.style.color = "black";

      // Generate the report content
      let reportHTML = `
        <div style="text-align: center; margin-bottom: 30px;">
          <h1 style="color: #1f2937; margin: 0; font-size: 24px;">ThreatPeek Security Scan Report</h1>
          <p style="color: #6b7280; margin: 5px 0;">Comprehensive Security Analysis</p>
        </div>
        
        <div style="margin-bottom: 20px; padding: 15px; background-color: #f9fafb; border-radius: 8px;">
          <h2 style="color: #1f2937; margin: 0 0 10px 0; font-size: 18px;">Scan Information</h2>
          <p style="margin: 5px 0;"><strong>Scanned URL:</strong> ${escapeHtml(scannedUrl)}</p>
          <p style="margin: 5px 0;"><strong>Scan Date:</strong> ${new Date().toLocaleDateString()}</p>
          <p style="margin: 5px 0;"><strong>Total Issues:</strong> ${totalIssues}</p>
        </div>
        
        <div style="margin-bottom: 20px;">
          <h2 style="color: #1f2937; margin: 0 0 15px 0; font-size: 18px;">Summary</h2>
          <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px;">
            <div style="padding: 10px; background-color: #dc2626; color: white; text-align: center; border-radius: 4px;">
              <div style="font-size: 20px; font-weight: bold;">${counts.critical}</div>
              <div style="font-size: 10px;">Critical</div>
            </div>
            <div style="padding: 10px; background-color: #ea580c; color: white; text-align: center; border-radius: 4px;">
              <div style="font-size: 20px; font-weight: bold;">${counts.high}</div>
              <div style="font-size: 10px;">High</div>
            </div>
            <div style="padding: 10px; background-color: #ca8a04; color: white; text-align: center; border-radius: 4px;">
              <div style="font-size: 20px; font-weight: bold;">${counts.medium}</div>
              <div style="font-size: 10px;">Medium</div>
            </div>
            <div style="padding: 10px; background-color: #16a34a; color: white; text-align: center; border-radius: 4px;">
              <div style="font-size: 20px; font-weight: bold;">${counts.low}</div>
              <div style="font-size: 10px;">Low</div>
            </div>
          </div>
        </div>
      `;

      if (aiSummary) {
        reportHTML += `
          <div style="margin-bottom: 20px;">
            <h2 style="color: #1f2937; margin: 0 0 10px 0; font-size: 18px;">AI Analysis</h2>
            <div style="padding: 15px; background-color: #f0f9ff; border-left: 4px solid #3b82f6; border-radius: 4px;">
              <pre style="margin: 0; white-space: pre-wrap; font-family: inherit;">${escapeHtml(aiSummary)}</pre>
            </div>
          </div>
        `;
      }

      reportHTML += `
        <div style="margin-bottom: 20px;">
          <h2 style="color: #1f2937; margin: 0 0 15px 0; font-size: 18px;">Detailed Findings</h2>
      `;

      allFindings.forEach((finding, index) => {
        const severityColor =
          finding.severity === "critical"
            ? "#dc2626"
            : finding.severity === "high"
            ? "#ea580c"
            : finding.severity === "medium"
            ? "#ca8a04"
            : "#16a34a";

        reportHTML += `
          <div style="margin-bottom: 15px; padding: 15px; border: 1px solid #e5e7eb; border-radius: 8px;">
            <div style="display: flex; align-items: center; margin-bottom: 10px;">
              <span style="background-color: ${severityColor}; color: white; padding: 4px 8px; border-radius: 4px; font-size: 10px; font-weight: bold; margin-right: 10px;">
                ${finding.severity.toUpperCase()}
              </span>
              <h3 style="margin: 0; font-size: 14px; color: #1f2937;">${
                index + 1
              }. ${escapeHtml(finding.title)}</h3>
            </div>
            <div style="font-size: 11px; color: #6b7280;">
              <p style="margin: 5px 0;"><strong>Category:</strong> ${
                finding.category
              }</p>
              <p style="margin: 5px 0;"><strong>Found:</strong> ${
                escapeHtml(maskEvidence(finding) || "N/A")
              }</p>
              <p style="margin: 5px 0;"><strong>File:</strong> ${
                escapeHtml(finding.location.file || finding.location.url || "N/A")
              }</p>
              <p style="margin: 5px 0;"><strong>Confidence:</strong> ${Math.round(
                finding.confidence * 100
              )}%</p>
            </div>
          </div>
        `;
      });

      reportHTML += `</div>`;

      reportDiv.innerHTML = reportHTML;
      document.body.appendChild(reportDiv);

      // Convert to canvas and then to PDF
      const canvas = await html2canvas(reportDiv, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: "#ffffff",
      });

      document.body.removeChild(reportDiv);

      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const imgWidth = 210;
      const pageHeight = 295;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;

      let position = 0;

      pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      pdf.save(`ThreatPeek-report-${scanId || "scan"}.pdf`);
    } catch (error) {
      console.error("Error generating PDF:", error);
      alert("Failed to generate PDF. Please try again.");
    }
  };

  if (isLoading) {
    const progress = scanData.progress;
    return (
      <main className="grid min-h-[calc(100vh-4rem)] place-items-center bg-primary px-4 text-primary-foreground">
        <div className="w-full max-w-xl" role="status">
          <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            {scanData.status === "running" ? "Scanning in progress" : "Loading the scan"}
          </h1>
          <p className="mt-3 break-all font-mono text-white/80">{scannedUrl}</p>
          <div className="mt-8 h-2 overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-white transition-all duration-500"
              style={{ width: `${progress ? Math.max(6, (progress.current / progress.total) * 100) : 6}%` }}
            />
          </div>
          <p className="mt-3 text-sm text-white/80">
            {progress ? `${progress.current} of ${progress.total} checks done` : "Starting the checks"}
          </p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="grid min-h-[calc(100vh-4rem)] place-items-center px-4">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-semibold tracking-tight">This scan could not be loaded</h1>
          <p className="mt-2 text-muted-foreground">{error}</p>
          <Button className="mt-6" onClick={() => window.history.back()}>
            Go back
          </Button>
        </div>
      </main>
    );
  }

  const enhancedResults = transformScanDataToEnhanced(scanData);
  const allFindings = enhancedResults.flatMap((category) => category.findings);
  const counts = Object.fromEntries(
    SEVERITIES.map((severity) => [severity, allFindings.filter((f) => f.severity === severity).length])
  ) as Record<Severity, number>;
  const totalIssues = allFindings.length;

  const downloadReport = (content: string, type: string, extension: string) => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `ThreatPeek-report-${scanId || "scan"}.${extension}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const textReport = () =>
    [
      "ThreatPeek security scan report",
      "",
      `Scanned: ${scannedUrl}`,
      `Date: ${new Date().toLocaleDateString()}`,
      `Total issues: ${totalIssues}`,
      ...SEVERITIES.map((severity) => `${SEVERITY_LABEL[severity]}: ${counts[severity]}`),
      "",
      ...(aiSummary ? ["AI assessment", aiSummary, ""] : []),
      "Findings",
      ...allFindings.flatMap((finding, index) => [
        "",
        `${index + 1}. ${finding.title}`,
        `   Severity: ${SEVERITY_LABEL[finding.severity]}`,
        `   Category: ${finding.category}`,
        `   Found: ${maskEvidence(finding) || "N/A"}`,
        `   File: ${finding.location.file || finding.location.url || "N/A"}`,
        `   Confidence: ${Math.round(finding.confidence * 100)}%`,
      ]),
    ].join("\n");

  return (
    <main className="mx-auto max-w-5xl space-y-12 px-4 py-10 sm:px-6">
      <header>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-balance text-4xl font-semibold leading-tight tracking-tight">
              {totalIssues === 0
                ? "No problems found"
                : `${totalIssues} ${totalIssues === 1 ? "problem" : "problems"} found`}
            </h1>
            <p className="mt-2 text-muted-foreground">
              {scanLabel} of <span className="break-all font-mono text-foreground">{scannedUrl}</span>
              {scanData.status === "partial" && ". Some checks did not finish."}
            </p>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="h-11">
                <Download className="h-4 w-4" aria-hidden />
                Download report
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={generatePDF}>PDF</DropdownMenuItem>
              <DropdownMenuItem onClick={() => downloadReport(textReport(), "text/plain", "txt")}>Text</DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => downloadReport(JSON.stringify(scanData, null, 2), "application/json", "json")}
              >
                JSON, with full values
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {totalIssues > 0 && (
          <dl className="mt-8 flex gap-1">
            {SEVERITIES.filter((severity) => counts[severity] > 0).map((severity) => (
              <div key={severity} className="min-w-16" style={{ flexGrow: counts[severity], flexBasis: 0 }}>
                <div className={cn("h-4 rounded-sm", SEVERITY_FILL[severity])} />
                <dd className="mt-3 text-4xl font-semibold tabular-nums">{counts[severity]}</dd>
                <dt className="text-sm text-muted-foreground">{SEVERITY_LABEL[severity]}</dt>
              </div>
            ))}
          </dl>
        )}
      </header>

      <section aria-labelledby="assessment-heading" className="rounded-xl bg-primary p-6 text-primary-foreground sm:p-8">
        <h2 id="assessment-heading" className="text-2xl font-semibold tracking-tight">
          AI assessment
        </h2>
        {aiLoading && (
          <p className="mt-4 animate-pulse text-white/80" role="status">
            Reading the results. Your keys are not sent.
          </p>
        )}
        {aiError && (
          <p className="mt-4 text-white/80">The AI could not be reached, so this is a basic summary.</p>
        )}
        {aiSummary && <p className="mt-4 max-w-[75ch] whitespace-pre-wrap leading-relaxed">{aiSummary}</p>}
      </section>

      {aiSummary && totalIssues > 0 && (
        <section aria-label="AI help" className="space-y-6">
          {(actionError || !user) && (
            <p className="text-sm text-muted-foreground">
              <Link href="/login" className="font-medium text-primary underline">
                Log in
              </Link>{" "}
              to get a plain English explanation and a list of fixes.
            </p>
          )}
          <AiHelp
            title="What does this mean?"
            detail="The same results, explained without jargon."
            action="Explain it"
            text={explainText}
            loading={explainLoading}
            disabled={!user}
            onRun={callExplain}
          />
          <AiHelp
            title="How do I fix it?"
            detail="Steps in order, most urgent first."
            action="Show the fixes"
            text={guideText}
            loading={guideLoading}
            disabled={!user}
            onRun={callGuide}
          />
        </section>
      )}

      <EnhancedResultsDisplay results={enhancedResults} />
    </main>
  );
}

function AiHelp({
  title,
  detail,
  action,
  text,
  loading,
  disabled,
  onRun,
}: {
  title: string;
  detail: string;
  action: string;
  text: string | null;
  loading: boolean;
  disabled: boolean;
  onRun: () => void;
}) {
  return (
    <div className="rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
        </div>
        <Button onClick={onRun} disabled={disabled || loading} className="h-11">
          {loading ? "Writing…" : action}
        </Button>
      </div>
      {text && <p className="mt-5 max-w-[75ch] whitespace-pre-wrap border-t pt-5 leading-relaxed">{text}</p>}
    </div>
  );
}

export default function ScanResults() {
  return <ScanResultsContent />;
}
