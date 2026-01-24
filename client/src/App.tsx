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
    // Check if the first node is a title
    let initialResults: any[] = [];
    let initialIndex = 0;
    
    if (nodes.length > 0 && nodes[0].isTitle) {
      initialResults = [{
        nodeId: nodes[0].id,
        original: nodes[0].text,
        input: "",
        score: 0,
        accuracy: 100,
        timeTaken: 0
      }];
      initialIndex = 1;
    }

    setGameState({
      nodes,
      currentIndex: initialIndex,
      score: 0,
      results: initialResults,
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
    // Restart with previous nodes and level
    if (gameState.nodes.length > 0) {
      handleStart(gameState.nodes, gameState.level);
    } else {
      // Fallback to idle if no nodes
      setGameState({
        nodes: [],
        currentIndex: 0,
        score: 0,
        results: [],
        status: "idle",
        level: 1
      });
    }
  };

  const handleHome = () => {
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
          onExit={handleHome}
        />
      )}

      {gameState.status === "finished" && (
        <Results 
          score={gameState.score}
          results={gameState.results}
          nodes={gameState.nodes}
          onRestart={handleRestart}
          onHome={handleHome}
        />
      )}

      <Toaster />
    </div>
  );
}

export default App;
