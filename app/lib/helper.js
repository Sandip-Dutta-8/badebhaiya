// Helper functions to convert form entries into ATS-friendly markdown.
//
// ATS parsing rules followed here:
// - No floated/positioned HTML (breaks reading order when text is extracted)
// - No emojis or decorative unicode glyphs (many parsers choke or drop the line)
// - No &nbsp; indentation hacks (renders as literal text in some parsers)
// - Dates placed inline after an em dash, not floated to the right
// - Single-column, linear top-to-bottom structure only

function formatEntry(entry) {
    const dateRange = entry.current
        ? `${entry.startDate} - Present`
        : `${entry.startDate} - ${entry.endDate}`;
    const linkLine = entry.link ? `\n${entry.link}` : "";
    const bullets = `- ${entry.description.replace(/\n/g, "\n- ")}`;
    return { dateRange, linkLine, bullets };
}

export function entriesToMarkdownWE(entries, type) {
    if (!entries?.length) return "";

    return (
        `## ${type}\n` +
        entries
            .map((entry) => {
                const { dateRange, linkLine, bullets } = formatEntry(entry);
                return `### ${entry.title} — ${entry.organization} (${dateRange})${linkLine}\n\n${bullets}`;
            })
            .join("\n\n")
    );
}

export function entriesToMarkdownEDU(entries, type) {
    if (!entries?.length) return "";

    return (
        `## ${type}\n` +
        entries
            .map((entry) => {
                const { dateRange, bullets } = formatEntry(entry);
                return `### ${entry.organization} — ${entry.title} (${dateRange})\n\n${bullets}`;
            })
            .join("\n\n")
    );
}

export function entriesToMarkdownPRO(entries, type) {
    if (!entries?.length) return "";

    return (
        `## ${type}\n` +
        entries
            .map((entry) => {
                const { dateRange, linkLine, bullets } = formatEntry(entry);
                return `### ${entry.title} — ${entry.organization} (${dateRange})${linkLine}\n\n${bullets}`;
            })
            .join("\n\n")
    );
}

// Leadership & Community entries share the same shape as Work Experience.
export function entriesToMarkdownLEAD(entries, type) {
    return entriesToMarkdownWE(entries, type);
}

// Simple line-separated list -> bullet markdown (used for Certifications & Awards).
export function listToMarkdown(text, type) {
    if (!text?.trim()) return "";
    const items = text
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
    if (!items.length) return "";

    return `## ${type}\n` + items.map((item) => `- ${item}`).join("\n");
}
