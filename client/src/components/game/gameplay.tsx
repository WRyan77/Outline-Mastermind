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
  // Progressive Expert Mode (level 7) - calculate hierarchy levels
  const isProgressiveMode = level === 7;
  const maxHierarchyLevel = Math.max(...nodes.map(n => n.indentation));
  
  // Get nodes at a specific hierarchy level (for progressive mode)
  const getNodesAtLevel = (hierarchyLevel: number) => {
    return nodes.filter(n => !n.isTitle && n.indentation === hierarchyLevel);
  };
  
  // Find first non-empty hierarchy level for progressive mode
  const findFirstNonEmptyLevel = () => {
    for (let lvl = 0; lvl <= maxHierarchyLevel; lvl++) {
      if (getNodesAtLevel(lvl).length > 0) return lvl;
    }
    return 0;
  };
  
  // Find next non-empty hierarchy level
  const findNextNonEmptyLevel = (currentLevel: number) => {
    for (let lvl = currentLevel + 1; lvl <= maxHierarchyLevel; lvl++) {
      if (getNodesAtLevel(lvl).length > 0) return lvl;
    }
    return -1; // No more levels
  };
  
  // Count total non-empty levels for progress display
  const countNonEmptyLevels = () => {
    let count = 0;
    for (let lvl = 0; lvl <= maxHierarchyLevel; lvl++) {
      if (getNodesAtLevel(lvl).length > 0) count++;
    }
    return count;
  };
  const totalNonEmptyLevels = countNonEmptyLevels();
  
  // Get the index of current level among non-empty levels (1-based)
  const getCurrentLevelIndex = () => {
    let index = 0;
    for (let lvl = 0; lvl <= currentHierarchyLevel; lvl++) {
      if (getNodesAtLevel(lvl).length > 0) index++;
    }
    return index;
  };
  
  // Progressive mode state - start at first non-empty level
  const [currentHierarchyLevel, setCurrentHierarchyLevel] = useState(() => 
    isProgressiveMode ? findFirstNonEmptyLevel() : 0
  );
  const [progressivePhase, setProgressivePhase] = useState<"levelIntro" | "playing" | "levelSummary">(
    isProgressiveMode ? "levelIntro" : "playing"
  );
  const [levelAccuracy, setLevelAccuracy] = useState(0);
  const [progressiveIndexInLevel, setProgressiveIndexInLevel] = useState(0);
  
  // Get current node set based on mode
  const currentLevelNodes = isProgressiveMode ? getNodesAtLevel(currentHierarchyLevel) : nodes;
  
  const [currentIndex, setCurrentIndex] = useState(() => {
    // Start at index 1 if the first node is a title (non-progressive mode)
    if (!isProgressiveMode && nodes[0]?.isTitle) return 1;
    return 0;
  });
  
  // In Expert levels (6, 7), we skip the memorization phase completely
  const [phase, setPhase] = useState<"memorize" | "recall" | "showCorrect" | "retry">(level >= 6 ? "recall" : "memorize");
  const [input, setInput] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  
  // Hint feature state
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
  
  // Calculate maxTime based on actual current node (handles both modes)
  const actualCurrentNode = isProgressiveMode 
    ? currentLevelNodes[progressiveIndexInLevel]
    : nodes[currentIndex];
  const maxTime = getMemorizeTimeForLevel(level, actualCurrentNode?.text.length || 0);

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

  // Space bar support for "Begin Level" and "Continue" screens
  useEffect(() => {
    const handleSpaceKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.shiftKey) {
        // Find if any button that "starts" or "continues" is visible and not in 'playing' phase
        if (isProgressiveMode) {
          if (progressivePhase === "levelIntro") {
            e.preventDefault();
            handleStartLevel();
          } else if (progressivePhase === "levelSummary") {
            e.preventDefault();
            handleProgressiveContinue();
          }
        }
      }
    };

    window.addEventListener("keydown", handleSpaceKeyDown);
    return () => window.removeEventListener("keydown", handleSpaceKeyDown);
  }, [progressivePhase, currentHierarchyLevel, levelAccuracy]);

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

  // Shift+Space to show ghost text (hint feature available on all levels)
  useEffect(() => {
    const handleCheatKeyDown = (e: KeyboardEvent) => {
      // Only activate when input is focused and ready (works on recall and retry phases)
      if (e.shiftKey && e.code === "Space" && (phase === "recall" || phase === "retry") && inputIsReady.current) {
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
  }, [phase]);

  // Touch handlers for mobile hint feature
  const handleTouchStart = () => {
    if ((phase === "recall" || phase === "retry") && inputIsReady.current) {
      setIsShowingGhost(true);
      setUsedCheatOnCurrentNode(true);
    }
  };

  const handleTouchEnd = () => {
    setIsShowingGhost(false);
  };

  // Detect if device is touch-enabled
  const isTouchDevice = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    
    // Get current node based on mode
    const currentNode = isProgressiveMode 
      ? currentLevelNodes[progressiveIndexInLevel]
      : nodes[currentIndex];
    
    if (!currentNode) return;
    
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
    const newResults = [...results, {
      nodeId: currentNode.id,
      original: currentNode.text,
      input,
      score,
      accuracy,
      timeTaken,
      usedCheat: usedCheatOnCurrentNode,
      wasRetried: isRetryAttempt,
      firstAttemptAccuracy: isRetryAttempt ? lastAttemptAccuracy : accuracy,
      hierarchyLevel: currentNode.indentation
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

    // Progressive Mode Logic
    if (isProgressiveMode) {
      const nextIndexInLevel = progressiveIndexInLevel + 1;
      
      // Check if we've completed all nodes at current hierarchy level
      if (nextIndexInLevel >= currentLevelNodes.length) {
        // Calculate average accuracy for this hierarchy level
        const levelResults = newResults.filter(r => r.hierarchyLevel === currentHierarchyLevel && !r.isTitle);
        const avgAccuracy = levelResults.length > 0 
          ? Math.round(levelResults.reduce((sum, r) => sum + r.accuracy, 0) / levelResults.length)
          : 0;
        
        setLevelAccuracy(avgAccuracy);
        setProgressivePhase("levelSummary");
        setInput("");
        setUsedCheatOnCurrentNode(false);
        setIsShowingGhost(false);
        setIsRetryAttempt(false);
        return;
      }
      
      // Move to next node in current level
      setProgressiveIndexInLevel(nextIndexInLevel);
      setPhase("recall");
      setInput("");
      setUsedCheatOnCurrentNode(false);
      setIsShowingGhost(false);
      setIsRetryAttempt(false);
      setStartTime(Date.now());
      return;
    }

    // Standard mode logic
    const totalPossiblePoints = nodes.length * 100;
    const currentPoints = newResults.reduce((acc, res) => acc + res.score, 0);
    const allPerfect = newResults.every(res => res.accuracy === 100 && !res.usedCheat && !res.wasRetried);
    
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
  
  // Handle advancing to next hierarchy level or ending in progressive mode
  const handleProgressiveContinue = () => {
    const nextLevel = findNextNonEmptyLevel(currentHierarchyLevel);
    
    if (levelAccuracy >= 95 && nextLevel !== -1) {
      // Advance to next non-empty hierarchy level - show level intro first
      setCurrentHierarchyLevel(nextLevel);
      setProgressiveIndexInLevel(0);
      setProgressivePhase("levelIntro");
      if (!isMuted) sounds.success();
    } else {
      // End the game - calculate final score
      const totalTestedNodes = results.filter(r => !r.isTitle).length;
      const totalPossiblePoints = totalTestedNodes * 100;
      const currentPoints = results.reduce((acc, res) => res.isTitle ? acc : acc + res.score, 0);
      const allPerfect = results.filter(r => !r.isTitle).every(res => res.accuracy === 100 && !res.usedCheat && !res.wasRetried);
      
      let finalScore = totalPossiblePoints > 0 
        ? Math.round((currentPoints / totalPossiblePoints) * 100000)
        : 0;
      if (!allPerfect && finalScore >= 100000) {
        finalScore = 99999;
      }
      
      onComplete(finalScore, results);
    }
  };
  
  // Handle repeating the last level played
  const handleRepeatLevel = () => {
    // Clear results for the current hierarchy level to allow a clean restart of just this level
    setResults(prev => prev.filter(r => r.hierarchyLevel !== currentHierarchyLevel));
    setProgressiveIndexInLevel(0);
    setProgressivePhase("levelIntro");
    if (!isMuted) sounds.transition();
  };

  // Start playing from level intro
  const handleStartLevel = () => {
    setProgressivePhase("playing");
    setPhase("recall");
    setStartTime(Date.now());
    setInput("");
    if (!isMuted) sounds.transition();
  };
  
  // Get current node based on mode
  const currentNode = isProgressiveMode 
    ? currentLevelNodes[progressiveIndexInLevel]
    : nodes[currentIndex];
  
  // Get the ghost text to show (remaining characters the user hasn't typed yet)
  const getGhostText = () => {
    if (!currentNode) return "";
    const fullAnswer = currentNode.text;
    if (input.length >= fullAnswer.length) return "";
    return fullAnswer.substring(input.length);
  };

  // Calculate progress based on mode
  const progress = isProgressiveMode
    ? currentLevelNodes.length > 0 
      ? ((progressiveIndexInLevel) / currentLevelNodes.length) * 100
      : 0
    : ((currentIndex) / nodes.length) * 100;
  
  // Get hierarchy level label
  const getHierarchyLabel = (level: number) => {
    const labels = ["I. MAIN HEADINGS", "A. SUBHEADINGS", "1. DETAILS", "a. SUB-DETAILS"];
    return labels[level] || `LVL ${level + 1} SUB-DETAILS`;
  };

  if (!currentNode && progressivePhase !== "levelSummary") return null;

  return (
    <div className="flex flex-col items-center justify-start min-h-screen py-8 px-4 w-full max-w-4xl mx-auto relative overflow-hidden h-screen">
      {/* Top Bar: Progress & Score */}
      <div className="w-full flex justify-between items-center mb-8 bg-card/30 p-4 rounded-lg border border-border backdrop-blur-sm z-10">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-mono text-muted-foreground">
            {isProgressiveMode ? getHierarchyLabel(currentHierarchyLevel) : "PROGRESS_STATUS"}
          </span>
          <div className="flex items-center gap-2">
             <Progress value={progress} className="w-32 h-2" />
             <span className="text-sm font-mono">
               {isProgressiveMode 
                 ? `${progressiveIndexInLevel + 1}/${currentLevelNodes.length}`
                 : `${currentIndex + 1}/${nodes.length}`
               }
             </span>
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
      <div 
        className="flex-1 w-full flex flex-col justify-start items-center relative z-10 gap-8 pt-4 overflow-y-auto min-h-0 scrollbar-hide" 
        ref={(el) => { 
          if (el) {
            el.scrollTop = el.scrollHeight;
          } 
        }}
      >
        
        <div className="w-full flex flex-col items-center gap-6 pb-[50vh]">
          {/* Output Log - hidden during level intro for fresh start */}
          <div className={`w-full max-w-2xl space-y-2 transition-opacity duration-300 ${
            isProgressiveMode && progressivePhase === "levelIntro" ? "opacity-0" : "opacity-100"
          }`}>
            <AnimatePresence>
              {(() => {
                const displayResults = [];
                
                if (!isProgressiveMode) {
                  displayResults.push(...results.map((res, idx) => ({
                    ...res,
                    node: nodes.find(n => n.id === res.nodeId) || nodes[idx]
                  })));
                } else {
                  // Progressive Mode: Sort results by their actual index in the 'nodes' array to maintain hierarchy
                  const sortedResults = [...results].sort((a, b) => {
                    const nodeAIdx = nodes.findIndex(n => n.id === a.nodeId);
                    const nodeBIdx = nodes.findIndex(n => n.id === b.nodeId);
                    return nodeAIdx - nodeBIdx;
                  });

                  displayResults.push(...sortedResults.filter((res) => {
                    const node = nodes.find(n => n.id === res.nodeId);
                    if (!node) return false;
                    
                    // Only show nodes up to the current hierarchy level
                    if (node.indentation > currentHierarchyLevel) return false;
                    
                    const currentNodeIdx = nodes.findIndex(n => n.id === currentNode?.id);
                    const resNodeIdx = nodes.findIndex(n => n.id === node.id);
                    
                    // For the current hierarchy level, only show nodes that have already been completed in this round
                    if (node.indentation === currentHierarchyLevel) {
                      const currentLevelNodes = getNodesAtLevel(currentHierarchyLevel);
                      const resIndexInLevel = currentLevelNodes.findIndex(n => n.id === node.id);
                      return resIndexInLevel <= progressiveIndexInLevel;
                    }
                    
                    // For parent levels (indentation < currentHierarchyLevel)
                    // We show nodes that appear before the current node in the original outline
                    return resNodeIdx < currentNodeIdx;
                  }).map(res => ({
                    ...res,
                    node: nodes.find(n => n.id === res.nodeId)
                  })));
                }

                // Add current node being answered (if in recall phase)
                if ((phase === "recall" || phase === "retry" || phase === "memorize") && currentNode && progressivePhase === "playing") {
                  // Check if already in results (standard mode moves next after submit)
                  const alreadyInResults = results.some(r => r.nodeId === currentNode.id);
                  if (!alreadyInResults) {
                    displayResults.push({
                      nodeId: currentNode.id,
                      original: "", // Will be filled by input in real-time if needed, but for now we just want prefix
                      isCurrent: true,
                      node: currentNode
                    });
                  }
                }

                // In Progressive mode, we might need to resort after adding current node
                if (isProgressiveMode) {
                  displayResults.sort((a, b) => {
                    const nodeAIdx = nodes.findIndex(n => n.id === a.node.id);
                    const nodeBIdx = nodes.findIndex(n => n.id === b.node.id);
                    return nodeAIdx - nodeBIdx;
                  });
                }

                return displayResults.map((res) => {
                  const node = res.node;
                  if (!node) return null;
                  return (
                    <motion.div
                      key={res.nodeId}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`font-mono text-sm border-l-2 pl-4 py-1 flex justify-between items-center ${
                        res.isCurrent ? "border-primary opacity-100" : "border-primary/30"
                      }`}
                    >
                      <div 
                        className="flex gap-2 items-baseline"
                        style={{ paddingLeft: `${node.indentation * 2}rem` }}
                      >
                        {!node.isTitle && (
                          <span className="text-primary/40 font-bold shrink-0">
                            {getPrefix(node.indentation, nodes, nodes.indexOf(node))}
                          </span>
                        )}
                        <span className={`${node.isTitle ? "text-lg font-bold text-primary" : "text-foreground/90"}`}>
                          {res.isCurrent ? (
                            <span className="text-primary/60">&nbsp;</span>
                          ) : res.original}
                        </span>
                      </div>
                      {!res.isTitle && !res.isCurrent && (
                        <div className="text-xs text-primary/50">
                          {res.accuracy}%
                        </div>
                      )}
                    </motion.div>
                  );
                });
              })()}
            </AnimatePresence>
          </div>

          <AnimatePresence mode="wait">
            {phase === "memorize" && currentNode && (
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
                       <span className="text-primary/40 text-right">{getPrefix(currentNode.indentation, nodes, nodes.indexOf(currentNode))}</span>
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

            {phase === "showCorrect" && currentNode && (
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
                       <span className="text-primary/40 text-right">
                         {getPrefix(currentNode.indentation, nodes, nodes.indexOf(currentNode))}
                       </span>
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

            {/* Progressive Mode Level Intro */}
            {isProgressiveMode && progressivePhase === "levelIntro" && (
              <motion.div
                key="levelIntro"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.4 }}
                className="text-center space-y-8 max-w-2xl w-full"
              >
                <div className="flex items-center justify-center gap-2 mb-4">
                  <ChevronRight className="w-5 h-5 text-primary" />
                  <span className="text-xs font-mono tracking-widest text-primary">PROGRESSIVE_MODE</span>
                </div>
                
                <div className="relative p-8 bg-black/40 border-y border-primary/20 backdrop-blur-md space-y-6">
                  <div className="text-sm font-mono text-muted-foreground">
                    LEVEL {getCurrentLevelIndex()} OF {totalNonEmptyLevels}
                  </div>
                  
                  <div className="text-4xl font-bold font-mono text-primary">
                    {getHierarchyLabel(currentHierarchyLevel)}
                  </div>
                  
                  <div className="text-sm font-mono text-muted-foreground">
                    {currentLevelNodes.length} {currentLevelNodes.length === 1 ? 'NODE' : 'NODES'} TO RECALL
                  </div>
                  
                  <div className="text-xs font-mono text-muted-foreground/70 mt-4">
                    Recall each item from memory. Need ≥95% accuracy to advance.
                  </div>
                </div>

                <Button
                  onClick={handleStartLevel}
                  className="font-mono bg-primary hover:bg-primary/90"
                  data-testid="button-start-level"
                >
                  BEGIN LEVEL
                </Button>
              </motion.div>
            )}

            {/* Progressive Mode Level Summary */}
            {isProgressiveMode && progressivePhase === "levelSummary" && (
              <motion.div
                key="levelSummary"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.3 }}
                className="text-center space-y-8 max-w-2xl w-full"
              >
                <div className="flex items-center justify-center gap-2 mb-4">
                  <ChevronRight className="w-5 h-5 text-primary" />
                  <span className="text-xs font-mono tracking-widest text-primary">LEVEL_COMPLETE</span>
                </div>
                
                <div className="relative p-8 bg-black/40 border-y border-primary/20 backdrop-blur-md space-y-6">
                  <div className="text-lg font-mono text-muted-foreground">
                    {getHierarchyLabel(currentHierarchyLevel)}
                  </div>
                  
                  <div className={`text-6xl font-bold font-mono ${levelAccuracy >= 95 ? 'text-green-400' : 'text-destructive'}`}>
                    {levelAccuracy}%
                  </div>
                  
                  <div className="text-sm font-mono text-muted-foreground">
                    {(() => {
                      const nextLvl = findNextNonEmptyLevel(currentHierarchyLevel);
                      if (levelAccuracy >= 95) {
                        return nextLvl !== -1 
                          ? "EXCELLENT! ADVANCING TO NEXT LEVEL..." 
                          : "PERFECT! ALL LEVELS COMPLETE!";
                      }
                      return "ACCURACY BELOW 95% - SESSION ENDING";
                    })()}
                  </div>

                  <div className="w-full h-1 bg-secondary/20 rounded-full overflow-hidden">
                    <div 
                      className={`h-full ${levelAccuracy >= 95 ? 'bg-green-400' : 'bg-destructive'}`}
                      style={{ width: `${levelAccuracy}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                  <Button
                    onClick={handleRepeatLevel}
                    variant="outline"
                    className="font-mono border-primary/20 hover:border-primary/50"
                    data-testid="button-repeat-level"
                  >
                    REPEAT LAST LEVEL
                  </Button>
                  <Button
                    onClick={handleProgressiveContinue}
                    className={`font-mono ${
                      levelAccuracy >= 95 && findNextNonEmptyLevel(currentHierarchyLevel) !== -1
                        ? 'bg-green-500 hover:bg-green-600 text-white'
                        : 'bg-primary hover:bg-primary/90'
                    }`}
                    data-testid="button-progressive-continue"
                  >
                    {(() => {
                      const nextLvl = findNextNonEmptyLevel(currentHierarchyLevel);
                      if (levelAccuracy >= 95 && nextLvl !== -1) {
                        return `ADVANCE TO ${getHierarchyLabel(nextLvl)}`;
                      }
                      return 'VIEW RESULTS';
                    })()}
                  </Button>
                </div>
              </motion.div>
            )}

            {(phase === "recall" || phase === "retry") && progressivePhase === "playing" && currentNode && (
              <motion.div
                key={phase}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2 }}
                className="w-full max-w-xl space-y-6"
              >
                {/* Progressive mode header with level progress */}
                {isProgressiveMode && (
                  <div className="text-center mb-2">
                    <div className="text-xs font-mono text-primary/80">
                      LEVEL {getCurrentLevelIndex()}/{totalNonEmptyLevels} — {getHierarchyLabel(currentHierarchyLevel)}
                    </div>
                    <div className="text-xs font-mono text-muted-foreground mt-1">
                      NODE {progressiveIndexInLevel + 1} OF {currentLevelNodes.length}
                    </div>
                  </div>
                )}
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
                          ? (isShowingGhost ? "" : "Type the correct answer...")
                          : (isShowingGhost ? "" : (isTouchDevice ? "Type... (hold PEEK to see)" : "Type... (SHIFT+SPACE to peek)"))
                      }
                      className={`h-16 text-lg md:text-xl font-mono bg-black/50 focus:ring-primary/30 ${
                        phase === "retry" ? "border-orange-500/50" : "border-primary/50"
                      }`}
                      autoComplete="off"
                      autoFocus
                      data-testid="input-recall"
                    />
                    {isShowingGhost && (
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
                  <div className="flex justify-between items-center text-xs font-mono text-muted-foreground px-1">
                    <span>ENTER_TO_SUBMIT</span>
                    <button
                      type="button"
                      onTouchStart={handleTouchStart}
                      onTouchEnd={handleTouchEnd}
                      onMouseDown={handleTouchStart}
                      onMouseUp={handleTouchEnd}
                      onMouseLeave={handleTouchEnd}
                      className="px-3 py-1 bg-primary/20 border border-primary/30 rounded text-primary hover:bg-primary/30 active:bg-primary/40 select-none touch-none"
                    >
                      PEEK
                    </button>
                    <span>INDENT_LEVEL: {currentNode.indentation}</span>
                  </div>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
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
