import jsPDF from "jspdf";

// ---------------------------------------------------------------------------
// ATS-friendly PDF generator.
//
// Unlike html2pdf/html2canvas (which rasterizes the page into an image),
// this writes real, selectable text directly into the PDF using jsPDF.
// That's what lets an ATS actually parse the resume's content.
//
// Layout rules deliberately followed:
// - Single column, top-to-bottom reading order
// - Standard section headers (SUMMARY, SKILLS, EXPERIENCE, EDUCATION, PROJECTS)
// - No tables, text boxes, columns, icons, or images
// - One core font family (Helvetica) — universally supported by parsers
// - Plain "-" / "•" bullets, no custom glyphs
// ---------------------------------------------------------------------------

const PAGE = { width: 595.28, height: 841.89 }; // A4 in points
const MARGIN = { top: 48, bottom: 48, left: 48, right: 48 };
const CONTENT_WIDTH = PAGE.width - MARGIN.left - MARGIN.right;

const FONT = "helvetica";
const COLOR = { text: 20, heading: 15, muted: 90, rule: 200 };

function stripMarkdown(str = "") {
    return str
        .replace(/<[^>]*>/g, "") // strip any leftover HTML tags
        .replace(/\*\*(.*?)\*\*/g, "$1") // bold markers
        .replace(/\*(.*?)\*/g, "$1") // italic markers
        .replace(/`(.*?)`/g, "$1") // inline code
        .replace(/\[(.*?)\]\((.*?)\)/g, "$1 ($2)") // links -> "text (url)"
        .replace(/&nbsp;/g, " ")
        .replace(/[\u2022\u25CF\u25CB]/g, "") // stray bullet glyphs mid-text
        .trim();
}

function newDoc() {
    return new jsPDF({ unit: "pt", format: "a4", compress: true });
}

function addPageIfNeeded(doc, y, neededHeight = 0) {
    if (y + neededHeight > PAGE.height - MARGIN.bottom) {
        doc.addPage();
        return MARGIN.top;
    }
    return y;
}

function drawSectionHeader(doc, y, title) {
    y = addPageIfNeeded(doc, y, 26);
    doc.setFont(FONT, "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(COLOR.heading);
    doc.text(title.toUpperCase(), MARGIN.left, y);
    y += 4;
    doc.setDrawColor(COLOR.rule);
    doc.setLineWidth(0.75);
    doc.line(MARGIN.left, y, PAGE.width - MARGIN.right, y);
    return y + 14;
}

function drawParagraph(doc, y, text, { size = 10, bold = false, indent = 0 } = {}) {
    doc.setFont(FONT, bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(COLOR.text);
    const lines = doc.splitTextToSize(text, CONTENT_WIDTH - indent);
    for (const line of lines) {
        y = addPageIfNeeded(doc, y, size * 1.35);
        doc.text(line, MARGIN.left + indent, y);
        y += size * 1.35;
    }
    return y;
}

function drawBullet(doc, y, text) {
    const bulletIndent = 12;
    doc.setFont(FONT, "normal");
    doc.setFontSize(10);
    doc.setTextColor(COLOR.text);
    const lines = doc.splitTextToSize(text, CONTENT_WIDTH - bulletIndent);
    lines.forEach((line, i) => {
        y = addPageIfNeeded(doc, y, 14);
        if (i === 0) doc.text("-", MARGIN.left, y);
        doc.text(line, MARGIN.left + bulletIndent, y);
        y += 14;
    });
    return y;
}

/**
 * Renders the header block: full name + a single contact line.
 */
function drawHeader(doc, { fullName, contactLine }) {
    let y = MARGIN.top;

    doc.setFont(FONT, "bold");
    doc.setFontSize(20);
    doc.setTextColor(COLOR.heading);
    doc.text(fullName || "", MARGIN.left, y);
    y += 20;

    if (contactLine) {
        doc.setFont(FONT, "normal");
        doc.setFontSize(9.5);
        doc.setTextColor(COLOR.muted);
        const lines = doc.splitTextToSize(contactLine, CONTENT_WIDTH);
        lines.forEach((line) => {
            doc.text(line, MARGIN.left, y);
            y += 13;
        });
    }

    y += 6;
    doc.setDrawColor(COLOR.rule);
    doc.setLineWidth(1);
    doc.line(MARGIN.left, y, PAGE.width - MARGIN.right, y);
    return y + 18;
}

/**
 * Parses the section-body markdown (summary/skills/experience/education/projects,
 * WITHOUT the name/contact block) and writes it into the doc.
 *
 * Recognized line types:
 *   "## Heading"        -> section header
 *   "### Sub heading"    -> role/degree line (bold)
 *   "- bullet text"      -> bullet point
 *   blank line           -> vertical spacing
 *   anything else         -> wrapped paragraph text
 */
function drawBody(doc, y, bodyMarkdown) {
    const lines = (bodyMarkdown || "").split("\n");

    for (let raw of lines) {
        const line = raw.trim();

        if (!line) {
            y += 6;
            continue;
        }

        if (line.startsWith("## ")) {
            y += 6;
            y = drawSectionHeader(doc, y, stripMarkdown(line.slice(3)));
            continue;
        }

        if (line.startsWith("### ")) {
            y = drawParagraph(doc, y, stripMarkdown(line.slice(4)), {
                size: 10.5,
                bold: true,
            });
            y += 2;
            continue;
        }

        if (line.startsWith("- ")) {
            y = drawBullet(doc, y, stripMarkdown(line.slice(2)));
            continue;
        }

        y = drawParagraph(doc, y, stripMarkdown(line));
    }

    return y;
}

/**
 * Builds a complete ATS-friendly resume PDF and returns the jsPDF document.
 * Caller decides whether to .save(filename) or .output('blob') it.
 *
 * @param {Object} params
 * @param {string} params.fullName
 * @param {string} params.contactLine - e.g. "email | phone | linkedin.com/in/x | site.com"
 * @param {string} params.bodyMarkdown - everything after the contact block
 */
export function buildAtsResumePdf({ fullName, contactLine, bodyMarkdown }) {
    const doc = newDoc();
    const y = drawHeader(doc, { fullName, contactLine });
    drawBody(doc, y, bodyMarkdown);
    return doc;
}

export function downloadAtsResumePdf(params, filename = "resume.pdf") {
    const doc = buildAtsResumePdf(params);
    doc.save(filename);
}
