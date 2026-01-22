import { useState } from "react";
import { Uploader } from "./components/game/uploader";
import { Gameplay } from "./components/game/gameplay";
import { Results } from "./components/game/results";
import { OutlineNode, GameState } from "./lib/game-logic";
import { Toaster } from "@/components/ui/toaster";

function App() {
  const [gameState, setGameState] = useState<GameState>({
    nodes: [],
    currentIndex: 0,
    score: 0,
    results: [],
    status: "idle",
    level: 1
  });

  const handleStart = (nodes: OutlineNode[], level: number) => {
    setGameState({
      nodes,
      currentIndex: 0,
      score: 0,
      results: [],
      status: "memorizing",
      level
    });
  };

  const handleComplete = (finalScore: number, results: any[]) => {
    setGameState(prev => ({
      ...prev,
      score: finalScore,
      results,
      status: "finished"
    }));
  };

  const handleRestart = () => {
    setGameState({
      nodes: [],
      currentIndex: 0,
      score: 0,
      results: [],
      status: "idle",
      level: 1
    });
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-primary/30">
      
      {gameState.status === "idle" && (
        <Uploader onStart={handleStart} />
      )}

      {(gameState.status === "memorizing" || gameState.status === "recalling") && (
        <Gameplay 
          nodes={gameState.nodes}
          level={gameState.level}
          onComplete={handleComplete}
          onExit={handleRestart}
        />
      )}

      {gameState.status === "finished" && (
        <Results 
          score={gameState.score}
          results={gameState.results}
          onRestart={handleRestart}
          onHome={handleRestart}
        />
      )}

      <Toaster />
    </div>
  );
}

export default App;
