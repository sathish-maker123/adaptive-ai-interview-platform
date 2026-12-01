import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Line, LineChart } from "recharts";
import { Activity, Award, Target, TrendingUp } from "lucide-react";
import { supabase } from "../lib/supabase";
import { dimensions, type Dimension } from "../lib/types";

type Session = { id: string; job_role: string; interview_type: string; difficulty: string; status: string; overall_score: number | null; started_at: string };
type EvaluationRow = {
  session_id: string; relevance_score: number | null; star_score: number | null;
  specificity_score: number | null; evidence_score: number | null;
  technical_correctness_score: number | null; filler_hedging_score: number | null;
  overall_score: number; strengths: string[] | null; weaknesses: string[] | null;
  suggestions: string[] | null; created_at: string;
};
const fieldFor: Record<Dimension, keyof EvaluationRow> = {
  relevance: "relevance_score", star_structure: "star_score", specificity: "specificity_score",
  evidence: "evidence_score", technical_correctness: "technical_correctness_score",
  filler_hedging: "filler_hedging_score"
};

export default function ProgressDashboard({ sessions }: { sessions: Session[] }) {
  const [evaluations, setEvaluations] = useState<EvaluationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    async function load() {
      if (!supabase) { setError("Supabase is not configured."); setLoading(false); return; }
      const { data, error: queryError } = await supabase.from("ai_evaluations")
        .select("session_id,relevance_score,star_score,specificity_score,evidence_score,technical_correctness_score,filler_hedging_score,overall_score,strengths,weaknesses,suggestions,created_at")
        .order("created_at", { ascending: false }).limit(500);
      if (!alive) return;
      if (queryError) setError(queryError.message);
      else setEvaluations((data ?? []) as EvaluationRow[]);
      setLoading(false);
    }
    load();
    return () => { alive = false; };
  }, []);

  const completed = useMemo(() => sessions.filter(s => s.status === "completed"), [sessions]);
  const chartData = useMemo(() => [...completed].reverse().map((s, i) => ({
    name: new Date(s.started_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    score: s.overall_score === null ? null : Number(s.overall_score),
    role: s.job_role,
    index: i + 1
  })).filter(x => x.score !== null), [completed]);
  const dimensionData = useMemo(() => dimensions.map(d => {
    const values = evaluations.map(e => e[fieldFor[d.key]]).filter((v): v is number => v !== null && v !== undefined).map(Number);
    return { dimension: d.label, score: values.length ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(1)) : 0, count: values.length };
  }), [evaluations]);
  const average = completed.length ? completed.reduce((sum, s) => sum + Number(s.overall_score ?? 0), 0) / completed.length : null;
  const allStrengths = evaluations.flatMap(e => Array.isArray(e.strengths) ? e.strengths : []).slice(0, 5);
  const allWeaknesses = evaluations.flatMap(e => Array.isArray(e.weaknesses) ? e.weaknesses : []).slice(0, 5);
  const suggestions = evaluations.flatMap(e => Array.isArray(e.suggestions) ? e.suggestions : []).slice(0, 5);

  if (loading) return <div className="panel analytics-empty">Loading your saved performance data…</div>;
  return <div className="analytics-page">
    {error && <div className="alert">Could not load evaluation details: {error}. Your session summary is still available below.</div>}
    <div className="analytics-kpis">
      <div className="stat-card"><div className="stat-icon"><Award size={19}/></div><div className="stat-label">Completed interviews</div><div className="stat-value">{completed.length}</div><div className="stat-hint">Saved completed sessions</div></div>
      <div className="stat-card"><div className="stat-icon"><Target size={19}/></div><div className="stat-label">Average score</div><div className="stat-value">{average === null ? "—" : average.toFixed(1) + "/10"}</div><div className="stat-hint">Across completed interviews</div></div>
      <div className="stat-card"><div className="stat-icon"><Activity size={19}/></div><div className="stat-label">Evaluated answers</div><div className="stat-value">{evaluations.length}</div><div className="stat-hint">AI evaluations saved</div></div>
      <div className="stat-card"><div className="stat-icon"><TrendingUp size={19}/></div><div className="stat-label">Latest score</div><div className="stat-value">{chartData.length ? chartData[chartData.length - 1].score!.toFixed(1) + "/10" : "—"}</div><div className="stat-hint">Most recent completed interview</div></div>
    </div>
    <div className="analytics-grid">
      <section className="panel analytics-chart"><h3>Interview score trend</h3><p className="muted">Your completed interview scores over time</p>
        {chartData.length ? <div className="chart-area"><ResponsiveContainer width="100%" height="100%"><LineChart data={chartData}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="name" tick={{fontSize:11}}/><YAxis domain={[0,10]} tick={{fontSize:11}}/><Tooltip formatter={(v:any)=>[`${v}/10`,"Score"]}/><Line type="monotone" dataKey="score" stroke="#536fe5" strokeWidth={3} dot={{r:4}} activeDot={{r:6}}/></LineChart></ResponsiveContainer></div> : <div className="analytics-empty">Complete an interview to see your score trend.</div>}
      </section>
      <section className="panel analytics-chart"><h3>Average dimension scores</h3><p className="muted">Based on your saved AI evaluations</p>
        {dimensionData.some(d => d.count > 0) ? <div className="chart-area"><ResponsiveContainer width="100%" height="100%"><BarChart data={dimensionData} layout="vertical" margin={{left:12,right:12}}><CartesianGrid strokeDasharray="3 3" horizontal={false}/><XAxis type="number" domain={[0,10]} tick={{fontSize:10}}/><YAxis type="category" dataKey="dimension" width={112} tick={{fontSize:10}}/><Tooltip formatter={(v:any)=>[`${v}/10`,"Average"]}/><Bar dataKey="score" fill="#7186ed" radius={[0,6,6,0]}/></BarChart></ResponsiveContainer></div> : <div className="analytics-empty">Dimension scores will appear after your first evaluated answer.</div>}
      </section>
    </div>
    <div className="analytics-grid insights-grid">
      <section className="panel"><h3>What you're doing well</h3><p className="muted">Strengths identified by your AI coach</p>{allStrengths.length ? <ul className="insight-list">{allStrengths.map((x,i)=><li key={i}>{x}</li>)}</ul> : <div className="analytics-empty compact">No strengths recorded yet.</div>}</section>
      <section className="panel"><h3>Areas to improve</h3><p className="muted">Patterns noticed across your answers</p>{allWeaknesses.length ? <ul className="insight-list">{allWeaknesses.map((x,i)=><li key={i}>{x}</li>)}</ul> : <div className="analytics-empty compact">No improvement areas recorded yet.</div>}</section>
    </div>
    <section className="panel"><h3>Recommended next steps</h3><p className="muted">Suggestions from your recent evaluations</p>{suggestions.length ? <ul className="insight-list">{suggestions.map((x,i)=><li key={i}>{x}</li>)}</ul> : <div className="analytics-empty compact">Complete an interview to receive personalized recommendations.</div>}</section>
    <section className="panel"><h3>Completed interview history</h3><p className="muted">Your saved sessions and final scores</p>{completed.length ? <div className="analytics-table">{[...completed].sort((a,b)=>new Date(b.started_at).getTime()-new Date(a.started_at).getTime()).map(s=><div className="analytics-row" key={s.id}><div><b>{s.job_role}</b><small>{s.interview_type} · {s.difficulty} · {new Date(s.started_at).toLocaleDateString()}</small></div><strong>{s.overall_score === null ? "—" : Number(s.overall_score).toFixed(1) + "/10"}</strong></div>)}</div> : <div className="analytics-empty compact">No completed interviews yet. Your real results will appear here—no sample data.</div>}</section>
  </div>;
}

