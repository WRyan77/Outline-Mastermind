import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { OutlineNode, calculateScore, getMemorizeTimeForLevel } from "@/lib/game-logic";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Send, Eye, EyeOff, ChevronRight, Volume2, VolumeX } from "lucide-react";
import confetti from "canvas-confetti";
import { sounds } from "@/lib/sounds";

const getPrefix = (indent: number, nodes: OutlineNode[], index: number) => {
  if (nodes[index].isTitle) return "";
  if (nodes[index].manualPrefix) return nodes[index].manualPrefix;
  
  // Custom logic for standard outline levels
  // Roman numerals (indent 0), Capital letters (indent 1), Arabic numerals (indent 2), Lowercase (indent 3+)
  
  let count = 0;
  const startIndex = nodes[0].isTitle ? 1 : 0;
  
  for (let i = startIndex; i <= index; i++) {
    if (nodes[i].indentation === indent) {
      let parentCurrent = -1;
      for (let j = index - 1; j >= 0; j--) {
        if (nodes[j].indentation < indent) {
          parentCurrent = j;
          break;
        }
      }
      
      let parentI = -1;
      for (let j = i - 1; j >= 0; j--) {
        if (nodes[j].indentation < indent) {
          parentI = j;
          break;
        }
      }
      
      if (parentI === parentCurrent) count++;
    }
  }

  if (indent === 0) {
    const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
    return roman[count - 1] + ".";
  }
  if (indent === 1) {
    return String.fromCharCode(64 + count) + ".";
  }
  if (indent === 2) {
    return count + ".";
  }
  return String.fromCharCode(96 + count) + ".";
};

interface GameplayProps {
  nodes: OutlineNode[];
  level: number;
  onComplete: (score: number, results: any[]) => void;
  onExit: () => void;
}

export function Gameplay({ nodes, level, onComplete, onExit }: GameplayProps) {
  const [currentIndex, setCurrentIndex] = useState(() => {
    // Start at index 1 if the first node is a title
    return nodes[0]?.isTitle ? 1 : 0;
  });
  
  // In Expert level (6) and Cheat mode (7), we skip the memorization phase completely
  const [phase, setPhase] = useState<"memorize" | "recall" | "showCorrect" | "retry">(level >= 6 ? "recall" : "memorize");
  const [input, setInput] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  
  // Cheat mode (level 7) state
  const [isShowingGhost, setIsShowingGhost] = useState(false);
  const [usedCheatOnCurrentNode, setUsedCheatOnCurrentNode] = useState(false);
  
  // Retry state for answers below 90%
  const [isRetryAttempt, setIsRetryAttempt] = useState(false);
  const [lastAttemptAccuracy, setLastAttemptAccuracy] = useState(0);
  const [results, setResults] = useState<any[]>(() => {
    // If the first node is a title, pre-populate results so it shows in the log
    if (nodes[0]?.isTitle) {
      return [{
        nodeId: nodes[0].id,
        original: nodes[0].text,
        input: nodes[0].text,
        score: 0,
        accuracy: 100,
        timeTaken: 0,
        isTitle: true
      }];
    }
    return [];
  });
  const [startTime, setStartTime] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  
  const inputRef = useRef<HTMLInputElement>(null);
  const inputIsReady = useRef(false);
  const phaseRef = useRef(phase);
  const maxTime = getMemorizeTimeForLevel(level, nodes[currentIndex]?.text.length || 0);

  // Sync phase ref
  useEffect(() => {
    phaseRef.current = phase;
    if (phase === "memorize" || phase === "showCorrect") {
      inputIsReady.current = false;
    }
    if (phase !== "showCorrect" && !isMuted) sounds.transition();
  }, [phase, isMuted]);

  // Timer for showCorrect phase - show correct answer for 3 seconds then allow retry
  useEffect(() => {
    if (phase === "showCorrect") {
      const timer = setTimeout(() => {
        setPhase("retry");
        setInput("");
        setStartTime(Date.now());
      }, 3000);
      return () => clearTimeout(timer);
    } else if (phase === "retry") {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [phase]);

  // Shared function to transition from memorize to recall
  const startRecallPhase = () => {
    if (phaseRef.current === "memorize") {
      setPhase("recall");
      setStartTime(Date.now());
    }
  };

  // Timer logic - Separate from keydown handler
  useEffect(() => {
    if (phase === "memorize") {
      setTimeLeft(maxTime);
      const interval = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 100) {
            clearInterval(interval);
            startRecallPhase();
            return 0;
          }
          return prev - 100;
        });
      }, 100);
      return () => clearInterval(interval);
    } else {
      // Focus input when entering recall phase
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [phase, currentIndex, maxTime]);

  // Persistent Keydown Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // If input is already ready and focused, let the native input handle it
      if (inputIsReady.current) return;

      // Ignore functional keys
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key.length !== 1 && e.code !== "Space") return;

      // Access phase via Ref to avoid re-binding listener
      const currentPhase = phaseRef.current;

      // If we are in memorize phase OR in recall phase but input isn't ready yet (transition gap)
      if (currentPhase === "memorize" || (currentPhase === "recall" && !inputIsReady.current)) {
         
         if (currentPhase === "memorize") {
            startRecallPhase();
         }
         
         // Append to input state
         // Note: e.key for space is " ", but we check code just in case
         const char = e.key;
         setInput(prev => prev + char);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []); // Run once and persist across renders

  // Cheat mode (level 7): Shift+Space to show ghost text
  useEffect(() => {
    if (level !== 7) return;

    const handleCheatKeyDown = (e: KeyboardEvent) => {
      // Only activate when input is focused and ready
      if (e.shiftKey && e.code === "Space" && phase === "recall" && inputIsReady.current) {
        e.preventDefault();
        setIsShowingGhost(true);
        setUsedCheatOnCurrentNode(true);
      }
    };

    const handleCheatKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.key === "Shift") {
        setIsShowingGhost(false);
      }
    };

    window.addEventListener("keydown", handleCheatKeyDown);
    window.addEventListener("keyup", handleCheatKeyUp);
    return () => {
      window.removeEventListener("keydown", handleCheatKeyDown);
      window.removeEventListener("keyup", handleCheatKeyUp);
    };
  }, [level, phase]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    
    const currentNode = nodes[currentIndex];
    const timeTaken = Date.now() - startTime;
    let { score, accuracy } = calculateScore(currentNode.text, input, timeTaken, maxTime);
    
    // Apply cheat penalty: reduce score by 30% if cheat was used on this node
    if (usedCheatOnCurrentNode) {
      score = Math.round(score * 0.7);
    }
    
    // If this is NOT a retry attempt and accuracy is below 90%, trigger retry flow
    // Don't record the failed attempt - only the retry will be recorded
    if (!isRetryAttempt && accuracy < 90) {
      // Play failure sound and show correct answer
      if (!isMuted) sounds.failure();
      setLastAttemptAccuracy(accuracy);
      setIsRetryAttempt(true);
      setPhase("showCorrect");
      return;
    }
    
    // Record the result - one result per node
    // For retry attempts, we use the retry accuracy for scoring (retry is a second chance)
    // The penalty for retrying is that you can't achieve 100,000 points
    const newResults = [...results, {
      nodeId: currentNode.id,
      original: currentNode.text,
      input,
      score,
      accuracy,
      timeTaken,
      usedCheat: usedCheatOnCurrentNode,
      wasRetried: isRetryAttempt, // Flag to show this node needed a retry
      firstAttemptAccuracy: isRetryAttempt ? lastAttemptAccuracy : accuracy
    }];
    setResults(newResults);
    setTotalScore(prev => prev + score);
    
    // Confetti for good answers
    if (accuracy >= 90) {
      if (!isMuted) sounds.success();
      if (!isRetryAttempt) {
        confetti({
          particleCount: 30,
          spread: 50,
          origin: { y: 0.8 },
          colors: ['#0ea5e9', '#22d3ee', '#ffffff'],
          disableForReducedMotion: true
        });
      }
    }

    const totalPossiblePoints = nodes.length * 100;
    // Calculate score from accumulated scores (consistent with totalScore)
    const currentPoints = newResults.reduce((acc, res) => acc + res.score, 0);
    const allPerfect = newResults.every(res => res.accuracy === 100 && !res.usedCheat && !res.wasRetried);
    
    // Normalize score to 100,000 max. 
    // It's only 100,000 if allPerfect is true and no cheats or retries were used.
    let finalScore = Math.round((currentPoints / totalPossiblePoints) * 100000);
    if (!allPerfect && finalScore >= 100000) {
      finalScore = 99999;
    }

    // Move to next node
    if (currentIndex < nodes.length - 1) {
      setCurrentIndex(prev => prev + 1);
      setPhase(level >= 6 ? "recall" : "memorize");
      setInput("");
      setTotalScore(finalScore);
      setUsedCheatOnCurrentNode(false);
      setIsShowingGhost(false);
      setIsRetryAttempt(false);
    } else {
      onComplete(finalScore, newResults);
    }
  };
  
  // Get the ghost text to show (remaining characters the user hasn't typed yet)
  const getGhostText = () => {
    const fullAnswer = currentNode.text;
    if (input.length >= fullAnswer.length) return "";
    return fullAnswer.substring(input.length);
  };

  const currentNode = nodes[currentIndex];

  if (!currentNode) return null;

  const progress = ((currentIndex) / nodes.length) * 100;

  return (
    <div className="flex flex-col items-center justify-between min-h-screen py-8 px-4 w-full max-w-4xl mx-auto relative overflow-hidden">
      {/* Top Bar: Progress & Score */}
      <div className="w-full flex justify-between items-center mb-8 bg-card/30 p-4 rounded-lg border border-border backdrop-blur-sm z-10">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-mono text-muted-foreground">PROGRESS_STATUS</span>
          <div className="flex items-center gap-2">
             <Progress value={progress} className="w-32 h-2" />
             <span className="text-sm font-mono">{currentIndex + 1}/{nodes.length}</span>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-primary"
              onClick={() => setIsMuted(!isMuted)}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </Button>
            <div className="flex flex-col items-end gap-1">
              <span className="text-xs font-mono text-muted-foreground">CURRENT_SCORE</span>
              <span className="text-xl font-mono text-primary font-bold tabular-nums">
                {totalScore.toString().padStart(6, '0')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Game Area */}
      <div className="flex-1 w-full flex flex-col justify-center items-center relative z-10 gap-8">
        
        {/* Output Log */}
        <div className="w-full max-w-2xl space-y-2 opacity-60">
          <AnimatePresence>
            {results.map((res, idx) => {
              const node = nodes.find(n => n.id === res.nodeId) || nodes[idx];
              return (
                <motion.div
                  key={res.nodeId}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="font-mono text-sm border-l-2 border-primary/30 pl-4 py-1 flex justify-between items-center"
                >
                  <div 
                    className="flex gap-2 items-baseline"
                    style={{ paddingLeft: `${node.indentation * 2}rem` }}
                  >
                    {!node.isTitle && (
                      <span 
                        className="text-primary/40 font-bold shrink-0"
                      >
                        {getPrefix(node.indentation, nodes, nodes.indexOf(node))}
                      </span>
                    )}
                    <span className={`${node.isTitle ? "text-lg font-bold text-primary" : "text-foreground/90"}`}>
                      {res.original}
                    </span>
                  </div>
                  {!res.isTitle && (
                    <div className="text-xs text-primary/50">
                      {res.accuracy}%
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        <AnimatePresence mode="wait">
          {phase === "memorize" && (
            <motion.div
              key="memorize"
              initial={{ opacity: 0, y: 20, filter: "blur(10px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -20, filter: "blur(5px)" }}
              transition={{ duration: 0.3 }}
              className="text-center space-y-8 max-w-2xl w-full cursor-pointer"
              onClick={startRecallPhase}
              data-testid="area-memorize-tap"
            >
              <div className="flex items-center justify-center gap-2 text-primary/60 mb-4 animate-pulse">
                <Eye className="w-5 h-5" />
                <span className="text-xs font-mono tracking-widest">MEMORIZE_SEQUENCE</span>
                <span className="text-xs font-mono tracking-widest opacity-60">• TAP TO CONTINUE</span>
              </div>
              
              <div className="relative p-12 bg-black/40 border-y border-primary/20 backdrop-blur-md">
                 <h2 
                   className="text-2xl md:text-4xl font-mono text-foreground leading-relaxed flex gap-4 justify-start items-baseline"
                 >
                   {!currentNode.isTitle && (
                     <span className="text-primary/40 text-right">{getPrefix(currentNode.indentation, nodes, currentIndex)}</span>
                   )}
                   <span className={`text-left ${currentNode.isTitle ? "text-primary glow-text" : ""}`}>
                    {currentNode.text}
                   </span>
                 </h2>
              </div>

              <div className="w-full h-1 bg-secondary/20 rounded-full overflow-hidden">
                <motion.div 
                  className="h-full bg-primary"
                  initial={{ width: "100%" }}
                  animate={{ width: "0%" }}
                  transition={{ duration: maxTime / 1000, ease: "linear" }}
                />
              </div>
            </motion.div>
          )}

          {phase === "showCorrect" && (
            <motion.div
              key="showCorrect"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.3 }}
              className="text-center space-y-6 max-w-2xl w-full"
            >
              <div className="flex items-center justify-center gap-2 text-destructive/80 mb-4">
                <Eye className="w-5 h-5" />
                <span className="text-xs font-mono tracking-widest">REVIEW_CORRECT_ANSWER</span>
                <span className="text-xs font-mono tracking-widest opacity-60">• {lastAttemptAccuracy}% ACCURACY</span>
              </div>
              
              <div className="relative p-12 bg-destructive/10 border-y border-destructive/30 backdrop-blur-md">
                 <h2 
                   className="text-2xl md:text-4xl font-mono text-foreground leading-relaxed flex gap-4 justify-start items-baseline"
                 >
                   {!currentNode.isTitle && (
                     <span className="text-primary/40 text-right">{getPrefix(currentNode.indentation, nodes, currentIndex)}</span>
                   )}
                   <span className="text-left text-primary">
                    {currentNode.text}
                   </span>
                 </h2>
              </div>

              <div className="text-sm font-mono text-muted-foreground animate-pulse">
                RETRY IN 3 SECONDS...
              </div>

              <div className="w-full h-1 bg-secondary/20 rounded-full overflow-hidden">
                <motion.div 
                  className="h-full bg-destructive"
                  initial={{ width: "100%" }}
                  animate={{ width: "0%" }}
                  transition={{ duration: 3, ease: "linear" }}
                />
              </div>
            </motion.div>
          )}

          {(phase === "recall" || phase === "retry") && (
            <motion.div
              key={phase}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2 }}
              className="w-full max-w-xl space-y-6"
            >
               <div className="flex items-center justify-center gap-2 mb-4" style={{ color: phase === "retry" ? "rgb(251 146 60)" : undefined }}>
                <EyeOff className="w-5 h-5" />
                <span className="text-xs font-mono tracking-widest">
                  {phase === "retry" ? "RETRY_SEQUENCE" : "RECALL_SEQUENCE"}
                </span>
                {phase === "retry" && (
                  <span className="text-xs font-mono tracking-widest opacity-60">• TRY AGAIN</span>
                )}
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="relative">
                  <Input
                    ref={inputRef}
                    onFocus={() => inputIsReady.current = true}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={
                      phase === "retry"
                        ? "Type the correct answer..."
                        : level === 7 
                          ? (isShowingGhost ? "" : "Hold SHIFT and SPACEBAR to peek...")
                          : "Type the sequence..."
                    }
                    className={`h-16 text-lg md:text-xl font-mono bg-black/50 focus:ring-primary/30 ${
                      phase === "retry" ? "border-orange-500/50" : "border-primary/50"
                    }`}
                    autoComplete="off"
                    autoFocus
                    data-testid="input-recall"
                  />
                  {level === 7 && isShowingGhost && phase !== "retry" && (
                    <div className="absolute inset-0 flex items-center pointer-events-none px-3 h-16">
                      <span className="text-lg md:text-xl font-mono text-transparent">{input}</span>
                      <span className="text-lg md:text-xl font-mono text-primary/40">{getGhostText()}</span>
                    </div>
                  )}
                  <Button 
                    type="submit" 
                    size="icon" 
                    className={`absolute right-2 top-2 h-12 w-12 border-0 ${
                      phase === "retry" 
                        ? "bg-orange-500/20 hover:bg-orange-500/40 text-orange-400" 
                        : "bg-primary/20 hover:bg-primary/40 text-primary"
                    }`}
                  >
                    <Send className="w-5 h-5" />
                  </Button>
                </div>
                <div className="flex justify-between text-xs font-mono text-muted-foreground px-1">
                  <span>ENTER_TO_SUBMIT</span>
                  <span>INDENT_LEVEL: {currentNode.indentation}</span>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <Button variant="ghost" className="mt-8 text-muted-foreground hover:text-destructive text-xs font-mono" onClick={onExit}>
        ABORT_MISSION
      </Button>

      {/* Decorative Background Elements */}
      <div className="absolute inset-0 pointer-events-none z-0">
        <div className="absolute top-1/4 left-10 w-64 h-64 bg-primary/5 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 right-10 w-96 h-96 bg-secondary/5 rounded-full blur-3xl animate-pulse delay-700" />
      </div>
    </div>
  );
}
