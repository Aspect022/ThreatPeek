import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  EnhancedResultsDisplay,
  type Finding,
  type ScanResultCategory,
} from "../enhanced-results-display";

const mockFindings: Finding[] = [
  {
    id: "finding-1",
    type: "API Key Exposure",
    severity: "critical",
    confidence: 0.9,
    title: "Exposed AWS API Key",
    description: "AWS API key found in JavaScript file",
    category: "secrets",
    location: {
      file: "app.js",
      line: 42,
    },
    evidence: {
      pattern: "AKIA[0-9A-Z]{16}",
      value: "AKIAIOSFODNN7EXAMPLE",
      context: "Found in variable assignment",
    },
    remediation: {
      steps: ["Rotate the API key immediately", "Use environment variables"],
      references: [
        "https://docs.aws.amazon.com/general/latest/gr/aws-sec-cred-types.html",
      ],
    },
  },
  {
    id: "finding-2",
    type: "Missing Security Header",
    severity: "medium",
    confidence: 0.8,
    title: "Missing X-Frame-Options Header",
    description:
      "X-Frame-Options header is missing, allowing clickjacking attacks",
    category: "headers",
    location: {
      url: "https://example.com",
    },
    evidence: {
      pattern: "Missing header",
      context: "Header analysis",
    },
    remediation: {
      steps: ["Add X-Frame-Options: DENY header", "Configure web server"],
      references: [],
    },
  },
  {
    id: "finding-3",
    type: "Exposed Configuration File",
    severity: "high",
    confidence: 0.95,
    title: "Accessible .env file",
    description: "Environment configuration file is publicly accessible",
    category: "files",
    location: {
      url: "https://example.com/.env",
    },
    evidence: {
      pattern: ".env file access",
      context: "HTTP 200 response",
    },
  },
];

const mockResults: ScanResultCategory[] = [
  {
    category: "secrets",
    findings: [mockFindings[0]],
    summary: {
      total: 1,
      critical: 1,
      high: 0,
      medium: 0,
      low: 0,
    },
  },
  {
    category: "headers",
    findings: [mockFindings[1]],
    summary: {
      total: 1,
      critical: 0,
      high: 0,
      medium: 1,
      low: 0,
    },
  },
  {
    category: "files",
    findings: [mockFindings[2]],
    summary: {
      total: 1,
      critical: 0,
      high: 1,
      medium: 0,
      low: 0,
    },
  },
];

describe("EnhancedResultsDisplay", () => {
  it("displays all category sections", () => {
    render(<EnhancedResultsDisplay results={mockResults} />);

    expect(screen.getByText("Keys and passwords")).toBeInTheDocument();
    expect(screen.getByText("Security headers")).toBeInTheDocument();
    expect(screen.getByText("Exposed files")).toBeInTheDocument();
  });

  it("shows findings when category is expanded", async () => {
    const user = userEvent.setup();
    render(<EnhancedResultsDisplay results={mockResults} />);

    // Secrets category should be expanded by default
    expect(screen.getByText("Exposed AWS API Key")).toBeInTheDocument();

    expect(
      screen.getByText("Missing X-Frame-Options Header")
    ).toBeInTheDocument();
  });

  it("filters findings by search term", async () => {
    const user = userEvent.setup();
    render(<EnhancedResultsDisplay results={mockResults} />);

    const searchInput = screen.getByPlaceholderText("Search findings...");
    await user.type(searchInput, "AWS");

    // Should show AWS finding
    expect(screen.getByText("Exposed AWS API Key")).toBeInTheDocument();

    // Should update the results count
    expect(screen.getByText("1 of 3 findings")).toBeInTheDocument();
  });

  it("has labelled filter and sort controls", () => {
    render(<EnhancedResultsDisplay results={mockResults} />);

    expect(screen.getByRole("combobox", { name: "Severity" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Category" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Sort by" })).toBeInTheDocument();
  });

  it("displays confidence scores when findings are expanded", async () => {
    const user = userEvent.setup();
    render(<EnhancedResultsDisplay results={mockResults} />);

    // Secrets category should be expanded by default, so we should see confidence scores
    expect(screen.getByText("90% sure")).toBeInTheDocument();
  });

  it("labels each finding with its severity", () => {
    render(<EnhancedResultsDisplay results={mockResults} />);

    expect(screen.getByText("Critical")).toHaveClass("text-white");
    expect(screen.getByText("Medium")).toBeInTheDocument();
  });

  it("shows only part of a secret", () => {
    render(<EnhancedResultsDisplay results={mockResults} />);

    expect(screen.getByText("AKIAIO••••••••••••••")).toBeInTheDocument();
    expect(screen.queryByText("AKIAIOSFODNN7EXAMPLE")).not.toBeInTheDocument();
  });

  it("shows file locations when available", () => {
    render(<EnhancedResultsDisplay results={mockResults} />);

    // Should show file location for the first finding
    expect(screen.getByText("app.js:42")).toBeInTheDocument();
  });

  it("shows URL locations when available", async () => {
    const user = userEvent.setup();
    render(<EnhancedResultsDisplay results={mockResults} />);

    expect(screen.getByText("https://example.com")).toBeInTheDocument();
  });

  it("displays loading state", () => {
    render(<EnhancedResultsDisplay results={[]} isLoading={true} />);

    // Should show loading skeleton
    expect(document.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("shows empty state when no findings match filters", async () => {
    const user = userEvent.setup();
    render(<EnhancedResultsDisplay results={mockResults} />);

    // Search for something that doesn't exist
    const searchInput = screen.getByPlaceholderText("Search findings...");
    await user.type(searchInput, "nonexistent");

    expect(
      screen.getByText("No findings match your filters")
    ).toBeInTheDocument();
  });

  it("expands and collapses categories correctly", async () => {
    const user = userEvent.setup();
    render(<EnhancedResultsDisplay results={mockResults} />);

    // Categories start open
    expect(
      screen.getByText("Missing X-Frame-Options Header")
    ).toBeInTheDocument();

    // Click to collapse
    await user.click(screen.getByText("Security headers"));
    expect(
      screen.queryByText("Missing X-Frame-Options Header")
    ).not.toBeInTheDocument();
  });
});
