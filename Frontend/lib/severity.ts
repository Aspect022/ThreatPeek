export const SEVERITIES = ["critical", "high", "medium", "low"] as const

export type Severity = (typeof SEVERITIES)[number]

export const SEVERITY_LABEL: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
}

/** Solid fills for bars and markers. */
export const SEVERITY_FILL: Record<Severity, string> = {
  critical: "bg-[#d4213d]",
  high: "bg-[#e8731c]",
  medium: "bg-[#e3b51c]",
  low: "bg-[#8b95ab]",
}

/** Text and background for small badges. */
export const SEVERITY_BADGE: Record<Severity, string> = {
  critical: "bg-[#d4213d] text-white",
  high: "bg-[#fde3cf] text-[#7d3503]",
  medium: "bg-[#fbeeb8] text-[#5c4700]",
  low: "bg-[#e8ebf2] text-[#3f485c]",
}
