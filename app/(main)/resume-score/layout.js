import { Suspense } from "react";
import { BarLoader } from "react-spinners";

export default function Layout({ children }) {
    return (
        <div className="px-5">
            <Suspense
                fallback={<BarLoader className="mt-4" width={"100%"} color="#8B5CF6" />}
            >
                {children}
            </Suspense>
        </div>
    );
}
