import { db } from "@/lib/prisma";
import { inngest } from "./client";
import Groq from "groq-sdk";

// ✅ Replace Gemini with Groq
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

export const generateIndustryInsights = inngest.createFunction(
    { name: "Generate Industry Insights" },
    { cron: "0 0 * * 0" }, // Run every Sunday at midnight
    async ({ event, step }) => {
        const industries = await step.run("Fetch industries", async () => {
            return await db.industryInsights.findMany({
                select: { industry: true },
            });
        });

        for (const { industry } of industries) {
            const prompt = `
          Analyze the current state of the ${industry} industry and provide insights in ONLY the following JSON format without any additional notes or explanations:
          {
            "salaryRanges": [
              { "role": "string", "min": number, "max": number, "median": number, "location": "string" }
            ],
            "growthRate": number,
            "demandLevel": "HIGH" | "MEDIUM" | "LOW",
            "topSkills": ["skill1", "skill2"],
            "marketOutlook": "POSITIVE" | "NEUTRAL" | "NEGATIVE",
            "keyTrends": ["trend1", "trend2"],
            "recommendedSkills": ["skill1", "skill2"]
          }
          
          IMPORTANT: Return ONLY the JSON. No additional text, notes, or markdown formatting.
          Include at least 5 common roles for salary ranges in India.
          Growth rate should be a percentage.
          Include at least 5 skills and trends.
        `;

            // ✅ Groq API call wrapped in step.run (step.ai.wrap is Gemini-specific)
            const insights = await step.run(`Generate ${industry} insights`, async () => {
                const result = await groq.chat.completions.create({
                    messages: [{ role: "user", content: prompt }],
                    model: "llama-3.3-70b-versatile",
                    temperature: 0.7,
                    max_tokens: 2048,
                    response_format: { type: "json_object" }, // ✅ Forces clean JSON
                });

                const text = result.choices[0]?.message?.content?.trim();
                return JSON.parse(text);
            });

            await step.run(`Update ${industry} insights`, async () => {
                await db.industryInsights.update({
                    where: { industry },
                    data: {
                        ...insights,
                        lastUpdated: new Date(),
                        nextUpdate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                    },
                });
            });
        }
    }
);