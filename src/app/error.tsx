"use client";
import { RotateCcw } from "lucide-react";
import { StatusScreen } from "@/components/status-screen";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <StatusScreen
      title="Let’s try that again."
      text="That didn’t load properly. Your saved learning is still here."
    >
      <button className="button" onClick={() => retry()}>
        <RotateCcw size={16} aria-hidden="true" />
        Try again
      </button>
    </StatusScreen>
  );
}
