import { OutlineNode } from "@/lib/game-logic";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Trophy, RefreshCcw, Home, CheckCircle2, XCircle } from "lucide-react";
import confetti from "canvas-confetti";
import { useEffect, useState } from "react";

interface ResultsProps {
  score: number;
  results: any[];
  nodes: OutlineNode[];
  onRestart: () => void;
  onHome: () => void;
}

interface LeaderboardEntry {
  outlineName: string;
  score: number;
  date: string;
}

export function Results({ score, results, nodes, onRestart, onHome }: ResultsProps) {
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem("memo_flow_leaderboard");
    const existing: LeaderboardEntry[] = saved ? JSON.parse(saved) : [];
    
    const outlineName = nodes[0]?.isTitle ? nodes[0].text : "Untitled Outline";
    const newEntry: LeaderboardEntry = {
      outlineName,
      score,
      date: new Date().toLocaleDateString()
    };
    
    const updated = [...existing, newEntry]
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
      
    localStorage.setItem("memo_flow_leaderboard", JSON.stringify(updated));
    setLeaderboard(updated);
  }, [score, nodes]);

  useEffect(() => {
    // Big confetti on mount
    const duration = 3000;
    const end = Date.now() + duration;

    (function frame() {
      confetti({
        particleCount: 5,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors: ['#0ea5e9', '#22d3ee']
      });
      confetti({
        particleCount: 5,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors: ['#8b5cf6', '#a78bfa']
      });

      if (Date.now() < end) {
        requestAnimationFrame(frame);
      }
    })();
  }, []);

  const averageAccuracy = Math.round(results.reduce((acc, curr) => acc + curr.accuracy, 0) / results.length);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-3 sm:p-4 w-full max-w-3xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-700">
      
      <div className="text-center mb-6 sm:mb-8 space-y-2">
        <div className="inline-flex items-center justify-center p-3 sm:p-4 rounded-full bg-primary/10 mb-3 sm:mb-4 ring-1 ring-primary/40 shadow-[0_0_20px_rgba(14,165,233,0.3)]">
          <Trophy className="w-10 h-10 sm:w-12 sm:h-12 text-primary" />
        </div>
        <h1 className="text-2xl sm:text-4xl font-bold font-mono text-foreground">MISSION_COMPLETE</h1>
        
        {/* Leaderboard Section */}
        <div className="mt-6 mb-8 bg-card/30 p-4 rounded-lg border border-primary/20 backdrop-blur-sm max-w-xl mx-auto">
          <h3 className="text-xs font-mono text-primary mb-3 uppercase tracking-widest">Global_High_Scores</h3>
          <div className="space-y-2">
            {leaderboard?.map((entry, i) => (
              <div key={i} className="flex justify-between items-center text-sm font-mono border-b border-white/5 pb-1 gap-4">
                <span className="text-muted-foreground text-left flex-1">
                  {i + 1}. {entry.outlineName}
                </span>
                <span className="text-primary font-bold shrink-0">{entry.score.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-6 sm:gap-8 justify-center mt-4">
          <div className="text-center">
            <p className="text-[10px] sm:text-xs text-muted-foreground font-mono">SCORE</p>
            <p className="text-2xl sm:text-3xl font-bold text-primary font-mono">{score.toLocaleString()}</p>
          </div>
          <div className="text-center">
            <p className="text-[10px] sm:text-xs text-muted-foreground font-mono">ACCURACY</p>
            <p className={`text-2xl sm:text-3xl font-bold font-mono ${averageAccuracy > 80 ? 'text-green-400' : 'text-yellow-400'}`}>
              {averageAccuracy}%
            </p>
          </div>
        </div>
      </div>

      <Card className="w-full max-h-[50vh] flex flex-col bg-card/50 backdrop-blur border-border/50 overflow-hidden">
        <div className="p-4 border-b border-border bg-muted/20 shrink-0">
          <h3 className="font-mono text-sm font-semibold text-muted-foreground">PERFORMANCE_LOG</h3>
        </div>
        <ScrollArea className="flex-1 min-h-0">
          <div className="space-y-4 p-4">
            {results.map((res, idx) => {
              const node = nodes.find(n => n.id === res.nodeId) || nodes[idx];
              // Safety check if node isn't found
              if (!node) return null;

              return (
                <div key={idx} className="flex flex-col gap-2 p-3 rounded-lg bg-black/20 hover:bg-black/40 transition-colors border border-border/30">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-muted-foreground">NODE_{idx + 1}</span>
                      {/* Indentation Indicator */}
                      {node.indentation > 0 && (
                        <span className="text-[10px] bg-primary/20 px-1.5 rounded text-primary/70 border border-primary/20">
                          INDENT:{node.indentation}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-mono ${res.accuracy > 90 ? 'text-green-400' : res.accuracy > 70 ? 'text-yellow-400' : 'text-red-400'}`}>
                        {res.accuracy.toFixed(1)}%
                      </span>
                      {res.accuracy === 100 ? <CheckCircle2 className="w-4 h-4 text-green-500"/> : null}
                    </div>
                  </div>
                  
                  <div 
                    className="flex flex-col gap-2 text-xs sm:text-sm font-mono border-l-2 border-primary/10 pl-2 sm:pl-3"
                    style={{ marginLeft: `${Math.min(node.indentation * 16, 48)}px` }}
                  >
                    <div className="text-muted-foreground break-words">
                      <span className="text-[10px] uppercase opacity-50 block">Original</span>
                      {res.original}
                    </div>
                    <div className={`break-words ${res.accuracy === 100 ? "text-green-400/80" : "text-white"}`}>
                      <span className="text-[10px] uppercase opacity-50 block">Input</span>
                      {res.input || <span className="text-red-500/50 italic">Empty</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </Card>

      <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 mt-6 sm:mt-8 w-full sm:w-auto">
        <Button onClick={onHome} variant="outline" className="font-mono border-primary/20 hover:border-primary/50 min-h-[48px] text-sm">
          <Home className="w-4 h-4 mr-2" />
          HOME
        </Button>
        <Button onClick={onRestart} className="font-mono bg-primary text-primary-foreground hover:bg-primary/90 min-h-[48px] text-sm">
          <RefreshCcw className="w-4 h-4 mr-2" />
          RESTART
        </Button>
      </div>

    </div>
  );
}
