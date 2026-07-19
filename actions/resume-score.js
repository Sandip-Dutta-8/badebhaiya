"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import Groq from "groq-sdk";
import { revalidatePath } from "next/cache";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB

/**
 * Builds the ATS-review prompt shared by both the saved-resume flow
 * and the ad-hoc uploaded-file flow.
 */
function buildAtsPrompt(resumeContent, industry) {
    return `
    You are an expert ATS (Applicant Tracking System) resume reviewer for the ${industry || "general"} industry.

    Analyze the following resume and return ONLY a JSON object, no additional text:

    {
      "atsScore": <integer 0-100>,
      "weakSections": [
        { "section": "string (e.g. Professional Summary)", "issue": "string, what's wrong", "excerpt": "string, the specific weak text, max 15 words" }
      ],
      "missingKeywords": ["string", "..."],
      "formattingIssues": ["string", "..."],
      "suggestions": ["string, actionable fix", "..."],
      "summary": "string, 1-2 sentence overall verdict"
    }

    Rules:
    - atsScore reflects how well this resume would pass an ATS scan and impress a recruiter.
    - List at most 5 weakSections, 8 missingKeywords, 5 formattingIssues, 6 suggestions.
    - Be specific and reference the resume's actual content, not generic advice.

    Resume content:
    """
    ${resumeContent}
    """
  `;
}

/** Calls Groq with the ATS-review prompt and returns the parsed report object. */
async function runAtsAnalysis(resumeContent, industry) {
    const prompt = buildAtsPrompt(resumeContent, industry);

    const result = await groq.chat.completions.create({
        messages: [{ role: "user", content: prompt }],
        model: "llama-3.3-70b-versatile",
        temperature: 0.4,
        max_tokens: 1500,
        response_format: { type: "json_object" },
    });

    const text = result.choices[0]?.message?.content?.trim();
    return JSON.parse(text);
}

/** Extracts plain text from an uploaded resume file (.pdf, .docx, .doc, .txt, .md). */
async function extractTextFromFile(file) {
    const name = (file.name || "").toLowerCase();
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (name.endsWith(".pdf")) {
        // pdf-parse (via pdfjs-dist) needs its worker explicitly configured in
        // Next.js/serverless environments, or it fails trying to resolve
        // pdf.worker.mjs from the bundled server chunks at runtime.
        const { getData } = await import("pdf-parse/worker");
        const { PDFParse } = await import("pdf-parse");
        PDFParse.setWorker(getData());

        const parser = new PDFParse({ data: buffer });
        try {
            const result = await parser.getText();
            return result.text;
        } finally {
            await parser.destroy();
        }
    }

    if (name.endsWith(".docx") || name.endsWith(".doc")) {
        const mammoth = await import("mammoth");
        const { value } = await mammoth.extractRawText({ buffer });
        return value;
    }

    // Fallback: treat as plain text (.txt, .md, etc.)
    return buffer.toString("utf-8");
}

/**
 * Runs an AI-based ATS analysis on the user's saved resume content
 * and stores/updates a ResumeScoreReport for it.
 */
export async function analyzeResume() {
    const { userId } = await auth();
    if (!userId) throw new Error("Unauthorized");

    const user = await db.user.findUnique({
        where: { clerkUserId: userId },
        include: { resume: true },
    });

    if (!user) throw new Error("User not found");
    if (!user.resume?.content) {
        throw new Error("No resume found. Please build your resume first.");
    }

    let report;
    try {
        report = await runAtsAnalysis(user.resume.content, user.industry);
    } catch (error) {
        console.error("Error analyzing resume:", error);
        throw new Error("Failed to analyze resume");
    }

    try {
        const saved = await db.resumeScoreReport.upsert({
            where: { resumeId: user.resume.id },
            update: {
                atsScore: report.atsScore,
                weakSections: report.weakSections || [],
                missingKeywords: report.missingKeywords || [],
                formattingIssues: report.formattingIssues || [],
                suggestions: report.suggestions || [],
                summary: report.summary || null,
            },
            create: {
                resumeId: user.resume.id,
                atsScore: report.atsScore,
                weakSections: report.weakSections || [],
                missingKeywords: report.missingKeywords || [],
                formattingIssues: report.formattingIssues || [],
                suggestions: report.suggestions || [],
                summary: report.summary || null,
            },
        });

        // Keep the quick-glance fields on Resume in sync too
        await db.resume.update({
            where: { id: user.resume.id },
            data: {
                atsScore: report.atsScore,
                feedback: report.summary || null,
            },
        });

        revalidatePath("/resume-score");
        return saved;
    } catch (error) {
        console.error("Error saving resume score report:", error);
        throw new Error("Failed to save resume score report");
    }
}

/** Fetches the latest stored score report for the user's resume, if any. */
export async function getResumeScoreReport() {
    const { userId } = await auth();
    if (!userId) throw new Error("Unauthorized");

    const user = await db.user.findUnique({
        where: { clerkUserId: userId },
        include: { resume: { include: { scoreReport: true } } },
    });

    if (!user) throw new Error("User not found");

    return {
        hasResume: !!user.resume,
        report: user.resume?.scoreReport || null,
    };
}

/**
 * Runs an AI-based ATS analysis on a resume file the user uploads on the fly
 * (PDF, DOCX/DOC, or plain text/markdown). This is independent of the
 * saved resume-builder content and is not persisted — it's a one-off check.
 */
export async function analyzeUploadedResume(formData) {
    const { userId } = await auth();
    if (!userId) throw new Error("Unauthorized");

    const user = await db.user.findUnique({ where: { clerkUserId: userId } });
    if (!user) throw new Error("User not found");

    const file = formData?.get?.("resumeFile");
    if (!file || typeof file === "string") {
        throw new Error("Please choose a resume file to upload.");
    }

    if (file.size > MAX_UPLOAD_BYTES) {
        throw new Error("File is too large. Please upload a file under 5MB.");
    }

    const allowedExtensions = [".pdf", ".docx", ".doc", ".txt", ".md"];
    const fileName = (file.name || "").toLowerCase();
    if (!allowedExtensions.some((ext) => fileName.endsWith(ext))) {
        throw new Error("Unsupported file type. Please upload a PDF, DOCX, or TXT resume.");
    }

    let resumeText;
    try {
        resumeText = await extractTextFromFile(file);
    } catch (error) {
        console.error("Error extracting resume text:", error);
        throw new Error("Couldn't read that file. Please try a different PDF or DOCX.");
    }

    if (!resumeText || !resumeText.trim()) {
        throw new Error("We couldn't find any readable text in that file.");
    }

    try {
        const report = await runAtsAnalysis(resumeText, user.industry);
        return { ...report, fileName: file.name };
    } catch (error) {
        console.error("Error analyzing uploaded resume:", error);
        throw new Error("Failed to analyze the uploaded resume");
    }
}