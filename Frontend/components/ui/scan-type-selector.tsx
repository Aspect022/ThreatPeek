"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { ChevronDown, GitBranch, Globe, Search } from "lucide-react";

export type ScanType = "url" | "repository" | "deep";

export interface ScanConfig {
  scanType: ScanType;
  url?: string;
  repositoryUrl?: string;
  options: {
    includeSecrets: boolean;
    includeFiles: boolean;
    includeHeaders: boolean;
    includeOwasp: boolean;
    maxDepth: number;
    timeout: number;
    confidenceThreshold: number;
  };
}

interface ScanTypeSelectorProps {
  onScanStart: (config: ScanConfig) => void;
  isLoading?: boolean;
}

export function ScanTypeSelector({
  onScanStart,
  isLoading = false,
}: ScanTypeSelectorProps) {
  const [selectedType, setSelectedType] = useState<ScanType>("url");
  const [url, setUrl] = useState("");
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [urlError, setUrlError] = useState("");
  const [repoError, setRepoError] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [options, setOptions] = useState({
    includeSecrets: true,
    includeFiles: true,
    includeHeaders: true,
    includeOwasp: true,
    maxDepth: 3,
    timeout: 30,
    confidenceThreshold: 0.7,
  });

  const validateUrl = (inputUrl: string): boolean => {
    try {
      const urlObj = new URL(inputUrl);
      return urlObj.protocol === "http:" || urlObj.protocol === "https:";
    } catch {
      return false;
    }
  };

  const validateRepositoryUrl = (inputUrl: string): boolean => {
    const githubPattern =
      /^https:\/\/github\.com\/[\w\-\.]+\/[\w\-\.]+(?:\.git)?(?:\/)?$/;
    const gitlabPattern =
      /^https:\/\/gitlab\.com\/[\w\-\.]+\/[\w\-\.]+(?:\.git)?(?:\/)?$/;
    return githubPattern.test(inputUrl) || gitlabPattern.test(inputUrl);
  };

  const handleUrlChange = (value: string) => {
    setUrl(value);
    if (value && !validateUrl(value)) {
      setUrlError("Please enter a valid HTTP or HTTPS URL");
    } else {
      setUrlError("");
    }
  };

  const handleRepositoryUrlChange = (value: string) => {
    setRepositoryUrl(value);
    if (value && !validateRepositoryUrl(value)) {
      setRepoError(
        "Please enter a valid GitHub or GitLab repository URL (e.g., https://github.com/user/repo)"
      );
    } else {
      setRepoError("");
    }
  };

  const handleScan = () => {
    const config: ScanConfig = {
      scanType: selectedType,
      options,
    };

    if (selectedType === "url" || selectedType === "deep") {
      if (!url || !validateUrl(url)) {
        setUrlError("Please enter a valid URL");
        return;
      }
      config.url = url;
    }

    if (selectedType === "repository") {
      if (!repositoryUrl || !validateRepositoryUrl(repositoryUrl)) {
        setRepoError("Please enter a valid repository URL");
        return;
      }
      config.repositoryUrl = repositoryUrl;
    }

    onScanStart(config);
  };

  const isRepository = selectedType === "repository";
  const target = isRepository ? repositoryUrl : url;
  const error = isRepository ? repoError : urlError;
  const selected = SCAN_TYPES.find((scanType) => scanType.type === selectedType)!;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        handleScan();
      }}
      className="rounded-xl border bg-card p-4 text-left text-card-foreground shadow-lg sm:p-5"
    >
      <fieldset>
        <legend className="sr-only">Scan type</legend>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
          {SCAN_TYPES.map(({ type, title, icon: Icon }) => (
            <label
              key={type}
              className={cn(
                "flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md px-2 text-center text-sm font-medium transition-colors focus-within:ring-2 focus-within:ring-ring",
                selectedType === type
                  ? "bg-card text-primary shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <input
                type="radio"
                name="scanType"
                value={type}
                checked={selectedType === type}
                onChange={() => setSelectedType(type)}
                className="sr-only"
              />
              <Icon className="hidden h-4 w-4 sm:block" aria-hidden />
              {title}
            </label>
          ))}
        </div>
      </fieldset>

      <p className="mt-3 text-sm text-muted-foreground">{selected.description}</p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <Label htmlFor="target" className="sr-only">
          {isRepository ? "Repository URL" : "Website URL"}
        </Label>
        <Input
          id="target"
          type="url"
          placeholder={isRepository ? "https://github.com/username/repository" : "https://example.com"}
          value={target}
          onChange={(e) =>
            isRepository ? handleRepositoryUrlChange(e.target.value) : handleUrlChange(e.target.value)
          }
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "target-error" : undefined}
          className={cn("h-12 flex-1 text-base md:text-base", error && "border-destructive")}
        />
        <Button type="submit" disabled={isLoading || !target} className="h-12 px-6 text-base">
          {isLoading ? "Starting…" : "Start scan"}
        </Button>
      </div>
      {error && (
        <p id="target-error" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <Collapsible open={showAdvanced} onOpenChange={setShowAdvanced} className="mt-3">
        <CollapsibleTrigger className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          Options
          <ChevronDown className={cn("h-4 w-4 transition-transform", showAdvanced && "rotate-180")} aria-hidden />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="grid gap-6 pt-3 sm:grid-cols-2">
          <div className="space-y-2">
            {TOGGLES.map(({ key, label }) => (
              <div key={key} className="flex items-center justify-between">
                <Label htmlFor={key} className="font-normal">
                  {label}
                </Label>
                <Switch
                  id={key}
                  checked={options[key]}
                  onCheckedChange={(checked) => setOptions((prev) => ({ ...prev, [key]: checked }))}
                />
              </div>
            ))}
          </div>
          <div className="space-y-3">
            {RANGES.map(({ key, label, min, max, step, format }) => (
              <div key={key}>
                <Label htmlFor={key} className="flex justify-between font-normal">
                  <span>{label}</span>
                  <span className="tabular-nums text-muted-foreground">{format(options[key])}</span>
                </Label>
                <input
                  id={key}
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={options[key]}
                  onChange={(e) => setOptions((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                  className="mt-1 w-full accent-primary"
                />
              </div>
            ))}
          </div>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </form>
  );
}

const SCAN_TYPES = [
  {
    type: "url" as ScanType,
    title: "Quick scan",
    icon: Globe,
    description: "Checks the page and its scripts for leaked keys and passwords.",
  },
  {
    type: "deep" as ScanType,
    title: "Deep scan",
    icon: Search,
    description: "Adds exposed files, security headers and OWASP checks.",
  },
  {
    type: "repository" as ScanType,
    title: "Repository",
    icon: GitBranch,
    description: "Clones a public GitHub or GitLab repository and checks its source code.",
  },
];

const TOGGLES = [
  { key: "includeSecrets", label: "Secrets" },
  { key: "includeFiles", label: "Exposed files" },
  { key: "includeHeaders", label: "Security headers" },
  { key: "includeOwasp", label: "OWASP checks" },
] as const;

const RANGES = [
  { key: "maxDepth", label: "Scan depth", min: 1, max: 5, step: 1, format: (v: number) => String(v) },
  { key: "timeout", label: "Timeout", min: 10, max: 120, step: 1, format: (v: number) => `${v} s` },
  {
    key: "confidenceThreshold",
    label: "Minimum confidence",
    min: 0.1,
    max: 1,
    step: 0.1,
    format: (v: number) => `${Math.round(v * 100)}%`,
  },
] as const;
