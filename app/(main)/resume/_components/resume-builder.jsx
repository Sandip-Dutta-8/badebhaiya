"use client"

import { saveResume } from "@/actions/resume"
import { resumeSchema } from "@/app/lib/schema"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import useFetch from "@/hooks/use-fetch"
import { zodResolver } from "@hookform/resolvers/zod"
import { AlertTriangle, BarChart3, Download, Edit, Loader2, Monitor, Save } from "lucide-react"
import { useEffect, useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { EntryForm } from "./entry-form"
import MDEditor from "@uiw/react-md-editor"
import { entriesToMarkdownEDU, entriesToMarkdownLEAD, entriesToMarkdownPRO, entriesToMarkdownWE, listToMarkdown } from "@/app/lib/helper"
import { useUser } from "@clerk/nextjs"
import { downloadAtsResumePdf } from "@/lib/ats-pdf"
import { getResumeScoreReport } from "@/actions/resume-score"
import { toast } from "sonner"
import Link from "next/link"

const ResumeBuilder = ({ initialContent }) => {

    const [activeTab, setActiveTab] = useState("edit");
    const [resumeMode, setResumeMode] = useState("preview");
    const [previewContent, setPreviewContent] = useState(initialContent);
    const [isGenerating, setIsGenerating] = useState(false);
    const [scoreReport, setScoreReport] = useState(null);
    const { user } = useUser();

    const {
        control,
        register,
        handleSubmit,
        watch,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(resumeSchema),
        defaultValues: {
            contactInfo: {},
            summary: "",
            skills: "",
            experience: [],
            education: [],
            projects: [],
            leadership: [],
            certifications: "",
        },
    });

    const {
        loading: isSaving,
        fn: saveResumeFn,
        data: saveResult,
        error: saveError,
    } = useFetch(saveResume);

    // Watch form fields for preview updates
    const formValues = watch();

    useEffect(() => {
        if (initialContent) setActiveTab("preview");
    }, [initialContent]);

    // Pull in the latest saved ATS score (if the user has run an analysis before)
    useEffect(() => {
        getResumeScoreReport()
            .then(({ report }) => setScoreReport(report))
            .catch(() => {
                // silently ignore - score badge is optional, not core functionality
            });
    }, []);

    // Update preview content when form values change
    useEffect(() => {
        if (activeTab === "edit") {
            const newContent = getCombinedContent();
            setPreviewContent(newContent ? newContent : initialContent);
        }
    }, [formValues, activeTab]);

    // Handle save result
    useEffect(() => {
        if (saveResult && !isSaving) {
            toast.success("Resume saved successfully!");
        }
        if (saveError) {
            toast.error(saveError.message || "Failed to save resume");
        }
    }, [saveResult, saveError, isSaving]);

    const getContactMarkdown = () => {
        const { contactInfo } = formValues;
        const parts = [];
        if (contactInfo.email) parts.push(contactInfo.email);
        if (contactInfo.mobile) parts.push(contactInfo.mobile);
        if (contactInfo.linkedin) parts.push(contactInfo.linkedin);
        if (contactInfo.github) parts.push(contactInfo.github);
        if (contactInfo.portfolio) parts.push(contactInfo.portfolio);

        return parts.length > 0
            ? `# ${user.fullName}\n\n${parts.join(" | ")}\n\n---`
            : "";
    };

    // Everything after the header divider ("---") is the actual resume body.
    // Kept separate so PDF generation can rebuild the header independently
    // of whatever the user has manually edited in the markdown tab.
    const extractBodyMarkdown = (content) => {
        if (!content) return "";
        const dividerIndex = content.indexOf("\n---");
        if (dividerIndex === -1) return content;
        return content.slice(dividerIndex + 4).trim();
    };

    const getCombinedContent = () => {
        const { summary, skills, experience, education, projects, leadership, certifications } = formValues;
        return [
            getContactMarkdown(),
            summary && `## Professional Summary\n${summary}`,
            entriesToMarkdownEDU(education, "Education"),
            skills && `## Skills\n${skills}`,
            entriesToMarkdownPRO(projects, "Projects"),
            entriesToMarkdownWE(experience, "Experience"),
            entriesToMarkdownLEAD(leadership, "Leadership & Community"),
            listToMarkdown(certifications, "Awards and Certifications"),
        ]
            .filter(Boolean)
            .join("\n\n");
    };

    const generatePDF = async () => {
        setIsGenerating(true);
        try {
            const { contactInfo } = formValues;
            const contactLine = [
                contactInfo.email,
                contactInfo.mobile,
                contactInfo.linkedin,
                contactInfo.github,
                contactInfo.portfolio,
            ]
                .filter(Boolean)
                .join("  |  ");

            const bodyMarkdown = extractBodyMarkdown(previewContent);

            downloadAtsResumePdf(
                {
                    fullName: user?.fullName || "Resume",
                    contactLine,
                    bodyMarkdown,
                },
                `${user?.fullName || "resume"}_resume.pdf`
            );

            toast.success("ATS-friendly PDF downloaded — real selectable text, no images.");
        } catch (error) {
            console.error("PDF generation error:", error);
            toast.error("Failed to generate PDF");
        } finally {
            setIsGenerating(false);
        }
    };


    const onSubmit = async () => {
        try {
            const formattedContent = previewContent
                .replace(/\n/g, "\n") // Normalize newlines
                .replace(/\n\s*\n/g, "\n\n") // Normalize multiple newlines to double newlines
                .trim();
            await saveResumeFn(formattedContent);
        } catch (error) {
            console.error("Save error:", error);
        }
    }

    return (
        <div data-color-mode="light" className="space-y-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                <div>
                    <h1 className="font-bold gradient-title text-5xl md:text-6xl">
                        Resume Builder
                    </h1>
                    <p className="text-sm text-muted-foreground mt-1">
                        Optimized for ATS parsing — plain text PDF export, no images or tables.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Link href="/resume-score">
                        <Button
                            type="button"
                            variant="outline"
                            className="flex items-center gap-2"
                        >
                            <BarChart3 className="h-4 w-4" />
                            {scoreReport
                                ? `ATS Score: ${scoreReport.atsScore}/100`
                                : "Check ATS Score"}
                        </Button>
                    </Link>
                    <Button
                        variant="destructive"
                        onClick={handleSubmit(onSubmit)}
                        disabled={isSaving}
                    >
                        {isSaving ? (
                            <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                Saving...
                            </>
                        ) : (
                            <>
                                <Save className="h-4 w-4" />
                                Save
                            </>
                        )}
                    </Button>
                    <Button
                        onClick={generatePDF}
                        disabled={isGenerating}
                    >
                        {isGenerating ? (
                            <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Generating PDF...
                            </>
                        ) : (
                            <>
                                <Download className="h-4 w-4" />
                                Download ATS PDF
                            </>
                        )}
                    </Button>
                </div>
            </div>

            <div className="flex p-3 gap-2 items-start border rounded-lg bg-muted/50 text-muted-foreground">
                <BarChart3 className="h-4 w-4 mt-0.5 shrink-0" />
                <span className="text-xs">
                    For the best ATS score: use standard section names, avoid tables/columns/images,
                    spell out acronyms once, and mirror keywords from the job description in your
                    Skills and Experience sections.
                </span>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList>
                    <TabsTrigger value="edit">Form</TabsTrigger>
                    <TabsTrigger value="preview">Markdown</TabsTrigger>
                </TabsList>

                <TabsContent value="edit">
                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
                        {/* Contact Information */}
                        <div className="space-y-4">
                            <h3 className="text-lg font-medium">Contact Information</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 border rounded-lg bg-muted/50">
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Email</label>
                                    <Input
                                        {...register("contactInfo.email")}
                                        type="email"
                                        placeholder="your@email.com"
                                        error={errors.contactInfo?.email}
                                    />
                                    {errors.contactInfo?.email && (
                                        <p className="text-sm text-red-500">
                                            {errors.contactInfo.email.message}
                                        </p>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Mobile Number</label>
                                    <Input
                                        {...register("contactInfo.mobile")}
                                        type="tel"
                                        placeholder="+91 234 567 8900"
                                    />
                                    {errors.contactInfo?.mobile && (
                                        <p className="text-sm text-red-500">
                                            {errors.contactInfo.mobile.message}
                                        </p>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">LinkedIn URL</label>
                                    <Input
                                        {...register("contactInfo.linkedin")}
                                        type="url"
                                        placeholder="https://linkedin.com/in/your-profile"
                                    />
                                    {errors.contactInfo?.linkedin && (
                                        <p className="text-sm text-red-500">
                                            {errors.contactInfo.linkedin.message}
                                        </p>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">
                                        Portfolio
                                    </label>
                                    <Input
                                        {...register("contactInfo.portfolio")}
                                        type="url"
                                        placeholder="https://portfolio.com"
                                    />
                                    {errors.contactInfo?.portfolio && (
                                        <p className="text-sm text-red-500">
                                            {errors.contactInfo.portfolio.message}
                                        </p>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">
                                        GitHub
                                    </label>
                                    <Input
                                        {...register("contactInfo.github")}
                                        type="url"
                                        placeholder="https://github.com/your-username"
                                    />
                                    {errors.contactInfo?.github && (
                                        <p className="text-sm text-red-500">
                                            {errors.contactInfo.github.message}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Summary */}
                        <div className="space-y-4">
                            <h3 className="text-lg font-medium">Professional Summary</h3>
                            <Controller
                                name="summary"
                                control={control}
                                render={({ field }) => (
                                    <Textarea
                                        {...field}
                                        className="h-32"
                                        placeholder="Write a compelling professional summary..."
                                        error={errors.summary}
                                    />
                                )}
                            />
                            {errors.summary && (
                                <p className="text-sm text-red-500">{errors.summary.message}</p>
                            )}
                        </div>

                        {/* Skills */}
                        <div className="space-y-4">
                            <h3 className="text-lg font-medium">Skills</h3>
                            <Controller
                                name="skills"
                                control={control}
                                render={({ field }) => (
                                    <Textarea
                                        {...field}
                                        className="h-32"
                                        placeholder="List your key skills (eg. JavaScript, Python)"
                                        error={errors.skills}
                                    />
                                )}
                            />
                            {errors.skills && (
                                <p className="text-sm text-red-500">{errors.skills.message}</p>
                            )}
                        </div>

                        {/* Education */}
                        <div className="space-y-4">
                            <h3 className="text-lg font-medium">Education</h3>
                            <Controller
                                name="education"
                                control={control}
                                render={({ field }) => (
                                    <EntryForm
                                        type="Education"
                                        placeholder="Organization"
                                        name="Qualification"
                                        entries={field.value}
                                        onChange={field.onChange}
                                    />
                                )}
                            />
                            {errors.education && (
                                <p className="text-sm text-red-500">
                                    {errors.education.message}
                                </p>
                            )}
                        </div>

                        {/* Projects */}
                        <div className="space-y-4">
                            <h3 className="text-lg font-medium">Projects</h3>
                            <Controller
                                name="projects"
                                control={control}
                                render={({ field }) => (
                                    <EntryForm
                                        type="Project"
                                        placeholder="Organization"
                                        name="Project name"
                                        entries={field.value}
                                        onChange={field.onChange}
                                    />
                                )}
                            />
                            {errors.projects && (
                                <p className="text-sm text-red-500">
                                    {errors.projects.message}
                                </p>
                            )}
                        </div>

                        {/* Experience */}
                        <div className="space-y-4">
                            <h3 className="text-lg font-medium">Experience</h3>
                            <Controller
                                name="experience"
                                control={control}
                                render={({ field }) => (
                                    <EntryForm
                                        type="Experience"
                                        placeholder="Organization"
                                        name="Title/Position"
                                        entries={field.value}
                                        onChange={field.onChange}
                                    />
                                )}
                            />
                            {errors.experience && (
                                <p className="text-sm text-red-500">
                                    {errors.experience.message}
                                </p>
                            )}
                        </div>

                        {/* Leadership & Community */}
                        <div className="space-y-4">
                            <h3 className="text-lg font-medium">Leadership & Community</h3>
                            <Controller
                                name="leadership"
                                control={control}
                                render={({ field }) => (
                                    <EntryForm
                                        type="Leadership"
                                        placeholder="Organization"
                                        name="Role"
                                        entries={field.value}
                                        onChange={field.onChange}
                                    />
                                )}
                            />
                            {errors.leadership && (
                                <p className="text-sm text-red-500">
                                    {errors.leadership.message}
                                </p>
                            )}
                        </div>

                        {/* Awards & Certifications */}
                        <div className="space-y-4">
                            <h3 className="text-lg font-medium">Awards & Certifications</h3>
                            <Controller
                                name="certifications"
                                control={control}
                                render={({ field }) => (
                                    <Textarea
                                        {...field}
                                        className="h-24"
                                        placeholder={"One per line, e.g.\nRunner-Up, College Internal Hackathon (May 2024)"}
                                        error={errors.certifications}
                                    />
                                )}
                            />
                            {errors.certifications && (
                                <p className="text-sm text-red-500">
                                    {errors.certifications.message}
                                </p>
                            )}
                        </div>
                    </form>
                </TabsContent>
                <TabsContent value="preview">
                    {activeTab === "preview" && (
                        <Button
                            variant="link"
                            type="button"
                            className="mb-2"
                            onClick={() =>
                                setResumeMode(resumeMode === "preview" ? "edit" : "preview")
                            }
                        >
                            {resumeMode === "preview" ? (
                                <>
                                    <Edit className="h-4 w-4" />
                                    Edit Resume
                                </>
                            ) : (
                                <>
                                    <Monitor className="h-4 w-4" />
                                    Show Preview
                                </>
                            )}
                        </Button>
                    )}

                    {activeTab === "preview" && resumeMode !== "preview" && (
                        <div className="flex p-3 gap-2 items-center border-2 border-yellow-600 text-yellow-600 rounded mb-2">
                            <AlertTriangle className="h-5 w-5" />
                            <span className="text-sm">
                                You will lose editied markdown if you update the form data.
                            </span>
                        </div>
                    )}

                    <div className="border rounded-lg">
                        <MDEditor
                            value={previewContent}
                            onChange={setPreviewContent}
                            height={800}
                            preview={resumeMode}
                        />
                    </div>
                </TabsContent>
            </Tabs>
        </div>
    )
}

export default ResumeBuilder