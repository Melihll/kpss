import { useState } from "react";
import { AdaptivePlanningPanel } from "../components/AdaptivePlanningPanel";
import { ExecutionPanel } from "../components/ExecutionPanel";
import { ProgressInsights } from "../components/ProgressInsights";
import { RevisionPanel } from "../components/RevisionPanel";
import { TopicPerformancePanel } from "../components/TopicPerformancePanel";
import { WeeklyReportPanel } from "../components/WeeklyReportPanel";
import "./progress-v5.css";

export function ProgressPage() {
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  return <section className="progress-page progress-insight-page page-frame">
    <header className="page-header compact-header progress-insight-header"><h1>İlerleme</h1></header>
    <ProgressInsights />
    <details className="pi-secondary" onToggle={event => { if (event.currentTarget.open) setToolsOpen(true); }}>
      <summary>Plan uyumu, konu performansı ve tekrarlar</summary>
      {toolsOpen && <div><WeeklyReportPanel /><TopicPerformancePanel /><RevisionPanel /><AdaptivePlanningPanel /></div>}
    </details>
    <details className="pi-secondary" onToggle={event => { if (event.currentTarget.open) setRecordsOpen(true); }}>
      <summary>Çalışma ve test kayıtları</summary>
      {recordsOpen && <div className="records-reveal"><ExecutionPanel /></div>}
    </details>
  </section>;
}
