"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import Groq from "groq-sdk";
import { revalidatePath } from "next/cache";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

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

    const prompt = `
    You are an expert ATS (Applicant Tracking System) resume reviewer for the ${user.industry || "general"} industry.

    Analyze the following resume (in markdown) and return ONLY a JSON object, no additional text:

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
    ${user.resume.content}
    """
  `;

    let report;
    try {
        const result = await groq.chat.completions.create({
            messages: [{ role: "user", content: prompt }],
            model: "llama-3.3-70b-versatile",
            temperature: 0.4,
            max_tokens: 1500,
            response_format: { type: "json_object" },
        });

        const text = result.choices[0]?.message?.content?.trim();
        report = JSON.parse(text);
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
