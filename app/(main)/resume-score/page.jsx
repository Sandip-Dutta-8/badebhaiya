import { getResumeScoreReport } from "@/actions/resume-score";
import ResumeScoreDashboard from "./_components/resume-score-dashboard";

const ResumeScorePage = async () => {
    const { hasResume, report } = await getResumeScoreReport();

    return (
        <div className="container mx-auto py-6">
            <ResumeScoreDashboard hasResume={hasResume} initialReport={report} />
        </div>
    );
};

export default ResumeScorePage;
