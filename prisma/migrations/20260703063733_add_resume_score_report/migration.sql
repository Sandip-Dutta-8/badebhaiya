-- CreateTable
CREATE TABLE "ResumeScoreReport" (
    "id" TEXT NOT NULL,
    "resumeId" TEXT NOT NULL,
    "atsScore" INTEGER NOT NULL,
    "weakSections" JSONB[],
    "missingKeywords" TEXT[],
    "formattingIssues" TEXT[],
    "suggestions" TEXT[],
    "summary" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResumeScoreReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ResumeScoreReport_resumeId_key" ON "ResumeScoreReport"("resumeId");

-- AddForeignKey
ALTER TABLE "ResumeScoreReport" ADD CONSTRAINT "ResumeScoreReport_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "Resume"("id") ON DELETE CASCADE ON UPDATE CASCADE;
