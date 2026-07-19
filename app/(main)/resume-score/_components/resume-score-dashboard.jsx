"use client";

import { analyzeResume, analyzeUploadedResume } from "@/actions/resume-score";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import useFetch from "@/hooks/use-fetch";
import {
    AlertTriangle,
    BarChart3,
    CheckCircle2,
    File,
    FileWarning,
    KeyRound,
    Loader2,
    RefreshCw,
    Sparkles,
    Upload,
    X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

const ACCEPTED_EXTENSIONS = [".pdf", ".docx", ".doc", ".txt", ".md"];
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function scoreColor(score) {
    if (score >= 80) return { text: "text-emerald-400", bar: "bg-emerald-500", ring: "ring-emerald-500/30" };
    if (score >= 60) return { text: "text-violet-400", bar: "bg-violet-500", ring: "ring-violet-500/30" };
    if (score >= 40) return { text: "text-amber-400", bar: "bg-amber-500", ring: "ring-amber-500/30" };
    return { text: "text-red-400", bar: "bg-red-500", ring: "ring-red-500/30" };
}

function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const ResumeScoreDashboard = ({ hasResume, initialReport }) => {
    const [report, setReport] = useState(initialReport);

    const {
        loading: isAnalyzing,
        fn: analyzeFn,
        data: analyzeResult,
        error: analyzeError,
    } = useFetch(analyzeResume);

    useEffect(() => {
        if (analyzeResult) {
            setReport(analyzeResult);
            toast.success("Resume analyzed successfully!");
        }
        if (analyzeError) {
            toast.error(analyzeError.message || "Failed to analyze resume");
        }
    }, [analyzeResult, analyzeError]);

    const score = report?.atsScore ?? 0;
    const colors = scoreColor(score);

    return (
        <div className="min-h-screen -mx-5 px-5 py-10 bg-[#0B0B10] text-slate-100">
            <div className="max-w-4xl mx-auto space-y-8">
                {/* Header */}
                <div className="space-y-4">
                    <h1 className="text-4xl md:text-5xl font-bold text-white">
                        Resume Score
                        <br />
                        &amp; Feedback
                    </h1>
                    <div className="h-1 w-40 bg-violet-500 rounded-full" />
                    <p className="text-xs font-semibold tracking-widest text-violet-400 uppercase">
                        Enhances existing resume builder
                    </p>
                </div>

                <Tabs defaultValue="builder" className="w-full">
                    <TabsList className="bg-white/5 border border-white/10">
                        <TabsTrigger value="builder">Your Resume</TabsTrigger>
                        <TabsTrigger value="upload">Upload Resume</TabsTrigger>
                    </TabsList>

                    {/* ----- Tab 1: built-in resume builder flow ----- */}
                    <TabsContent value="builder" className="space-y-8 pt-2">
                        {!hasResume ? (
                            <div className="rounded-xl border border-white/10 bg-white/5 p-6 flex items-center gap-3">
                                <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
                                <p className="text-slate-300 text-sm">
                                    You haven&apos;t built a resume yet.{" "}
                                    <Link href="/resume" className="text-violet-400 underline underline-offset-4">
                                        Build your resume
                                    </Link>{" "}
                                    first, then come back to get your ATS score.
                                </p>
                            </div>
                        ) : (
                            <>
                                <ReportPanel report={report} colors={colors} score={score} />

                                {/* CTA */}
                                <Button
                                    onClick={analyzeFn}
                                    disabled={isAnalyzing}
                                    className="w-full md:w-auto bg-gradient-to-r from-violet-600 to-violet-500 hover:from-violet-500 hover:to-violet-400 text-white font-semibold px-6 py-6 rounded-lg shadow-lg shadow-violet-900/40"
                                >
                                    {isAnalyzing ? (
                                        <>
                                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                            Analyzing Resume...
                                        </>
                                    ) : report ? (
                                        <>
                                            <RefreshCw className="mr-2 h-4 w-4" />
                                            Re-analyze Resume+
                                        </>
                                    ) : (
                                        <>
                                            <BarChart3 className="mr-2 h-4 w-4" />
                                            Resume+
                                        </>
                                    )}
                                </Button>
                            </>
                        )}
                    </TabsContent>

                    {/* ----- Tab 2: upload-a-file flow ----- */}
                    <TabsContent value="upload" className="pt-2">
                        <UploadResumePanel />
                    </TabsContent>
                </Tabs>
            </div>
        </div>
    );
};

/** Score card + feedback cards, shared by both the builder flow and the upload flow. */
const ReportPanel = ({ report, colors, score }) => (
    <>
        {/* Score card */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 md:p-8 space-y-6">
            <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">ATS Score</h2>
                {report && (
                    <span className={`text-2xl font-bold ${colors.text}`}>
                        {score} <span className="text-slate-500 text-base font-medium">/ 100</span>
                    </span>
                )}
            </div>

            {report ? (
                <Progress
                    value={score}
                    className="h-3 bg-white/10 [&>div]:bg-gradient-to-r [&>div]:from-violet-600 [&>div]:to-violet-400"
                />
            ) : (
                <div className="h-3 w-full rounded-full bg-white/10" />
            )}

            {report?.summary && <p className="text-sm text-slate-400">{report.summary}</p>}
        </div>

        {report ? (
            <div className="grid md:grid-cols-2 gap-4">
                {/* Weak sections */}
                <FeedbackCard icon={<FileWarning className="h-5 w-5 text-red-400" />} title="Weak sections highlighted">
                    {report.weakSections?.length ? (
                        <ul className="space-y-3">
                            {report.weakSections.map((w, i) => (
                                <li key={i} className="text-sm">
                                    <span className="font-medium text-red-300">{w.section}</span>
                                    <p className="text-slate-400">{w.issue}</p>
                                    {w.excerpt && (
                                        <p className="mt-1 text-xs text-slate-500 border-l-2 border-red-500/40 pl-2 italic">
                                            &ldquo;{w.excerpt}&rdquo;
                                        </p>
                                    )}
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyGood text="No weak sections detected" />
                    )}
                </FeedbackCard>

                {/* Missing keywords */}
                <FeedbackCard icon={<KeyRound className="h-5 w-5 text-amber-400" />} title="Missing ATS keywords">
                    {report.missingKeywords?.length ? (
                        <div className="flex flex-wrap gap-2">
                            {report.missingKeywords.map((kw, i) => (
                                <span
                                    key={i}
                                    className="text-xs px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20"
                                >
                                    {kw}
                                </span>
                            ))}
                        </div>
                    ) : (
                        <EmptyGood text="No missing keywords found" />
                    )}
                </FeedbackCard>

                {/* Formatting issues */}
                <FeedbackCard icon={<BarChart3 className="h-5 w-5 text-orange-400" />} title="Formatting issues detected">
                    {report.formattingIssues?.length ? (
                        <ul className="space-y-2 text-sm text-slate-400 list-disc list-inside">
                            {report.formattingIssues.map((f, i) => (
                                <li key={i}>{f}</li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyGood text="Formatting looks clean" />
                    )}
                </FeedbackCard>

                {/* Suggestions */}
                <FeedbackCard icon={<Sparkles className="h-5 w-5 text-violet-400" />} title="Actionable fix suggestions">
                    {report.suggestions?.length ? (
                        <ul className="space-y-2 text-sm text-slate-400 list-disc list-inside">
                            {report.suggestions.map((s, i) => (
                                <li key={i}>{s}</li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyGood text="No further suggestions" />
                    )}
                </FeedbackCard>
            </div>
        ) : (
            <ul className="space-y-3 text-slate-400 text-sm">
                <BulletItem text="Weak sections highlighted in red" />
                <BulletItem text="Missing ATS keywords flagged" />
                <BulletItem text="Formatting issues detected" />
                <BulletItem text="Actionable fix suggestions" />
            </ul>
        )}
    </>
);

/** Upload-a-resume-file panel: pick a file, analyze it, show the same-shaped report. */
const UploadResumePanel = () => {
    const [file, setFile] = useState(null);
    const [isDragging, setIsDragging] = useState(false);
    const inputRef = useRef(null);

    const {
        loading: isAnalyzing,
        fn: analyzeUploadFn,
        data: uploadReport,
        error: uploadError,
        setData: setUploadReport,
    } = useFetch(analyzeUploadedResume);

    useEffect(() => {
        if (uploadReport) {
            toast.success("Uploaded resume analyzed successfully!");
        }
        if (uploadError) {
            toast.error(uploadError.message || "Failed to analyze uploaded resume");
        }
    }, [uploadReport, uploadError]);

    const validateAndSetFile = (candidate) => {
        if (!candidate) return;

        const nameLower = candidate.name.toLowerCase();
        const isAccepted = ACCEPTED_EXTENSIONS.some((ext) => nameLower.endsWith(ext));
        if (!isAccepted) {
            toast.error("Please upload a PDF, DOCX, DOC, TXT, or MD file.");
            return;
        }
        if (candidate.size > MAX_FILE_BYTES) {
            toast.error("File is too large. Please upload a file under 5MB.");
            return;
        }

        setFile(candidate);
        setUploadReport(undefined);
    };

    const handleInputChange = (e) => {
        validateAndSetFile(e.target.files?.[0]);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);
        validateAndSetFile(e.dataTransfer.files?.[0]);
    };

    const handleRemoveFile = () => {
        setFile(null);
        setUploadReport(undefined);
        if (inputRef.current) inputRef.current.value = "";
    };

    const handleAnalyze = () => {
        if (!file) {
            toast.error("Choose a resume file first.");
            return;
        }
        const formData = new FormData();
        formData.append("resumeFile", file);
        analyzeUploadFn(formData);
    };

    const score = uploadReport?.atsScore ?? 0;
    const colors = scoreColor(score);

    return (
        <div className="space-y-8">
            {/* Dropzone */}
            <div
                onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${isDragging ? "border-violet-400 bg-violet-500/10" : "border-white/15 bg-white/[0.02]"
                    }`}
            >
                <input
                    ref={inputRef}
                    type="file"
                    accept={ACCEPTED_EXTENSIONS.join(",")}
                    onChange={handleInputChange}
                    className="hidden"
                    id="resume-upload-input"
                />

                {!file ? (
                    <label htmlFor="resume-upload-input" className="cursor-pointer flex flex-col items-center gap-3">
                        <div className="h-12 w-12 rounded-full bg-violet-500/10 flex items-center justify-center">
                            <Upload className="h-6 w-6 text-violet-400" />
                        </div>
                        <div>
                            <p className="text-slate-200 font-medium">
                                Drag & drop your resume, or{" "}
                                <span className="text-violet-400 underline underline-offset-4">browse</span>
                            </p>
                            <p className="text-xs text-slate-500 mt-1">PDF, DOCX, DOC, or TXT — up to 5MB</p>
                        </div>
                    </label>
                ) : (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-left">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="h-10 w-10 rounded-lg bg-violet-500/10 flex items-center justify-center shrink-0">
                                <File className="h-5 w-5 text-violet-400" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm font-medium text-slate-200 truncate">{file.name}</p>
                                <p className="text-xs text-slate-500">{formatBytes(file.size)}</p>
                            </div>
                        </div>
                        <button
                            onClick={handleRemoveFile}
                            className="text-slate-500 hover:text-slate-300 shrink-0"
                            aria-label="Remove file"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                )}
            </div>

            <Button
                onClick={handleAnalyze}
                disabled={isAnalyzing || !file}
                className="w-full md:w-auto bg-gradient-to-r from-violet-600 to-violet-500 hover:from-violet-500 hover:to-violet-400 text-white font-semibold px-6 py-6 rounded-lg shadow-lg shadow-violet-900/40"
            >
                {isAnalyzing ? (
                    <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Analyzing Resume...
                    </>
                ) : uploadReport ? (
                    <>
                        <RefreshCw className="mr-2 h-4 w-4" />
                        Re-analyze Uploaded Resume
                    </>
                ) : (
                    <>
                        <BarChart3 className="mr-2 h-4 w-4" />
                        Analyze Uploaded Resume
                    </>
                )}
            </Button>

            {(uploadReport || isAnalyzing) && (
                <div className="space-y-8">
                    <ReportPanel report={uploadReport} colors={colors} score={score} />
                </div>
            )}
        </div>
    );
};

const FeedbackCard = ({ icon, title, children }) => (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5 space-y-3">
        <div className="flex items-center gap-2">
            {icon}
            <h3 className="text-sm font-semibold text-white">{title}</h3>
        </div>
        {children}
    </div>
);

const EmptyGood = ({ text }) => (
    <div className="flex items-center gap-2 text-sm text-emerald-400">
        <CheckCircle2 className="h-4 w-4" />
        {text}
    </div>
);

const BulletItem = ({ text }) => (
    <li className="flex items-center gap-3">
        <span className="h-1.5 w-1.5 rounded-full bg-violet-500 shrink-0" />
        {text}
    </li>
);

export default ResumeScoreDashboard;