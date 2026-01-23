export interface OutlineNode {
  id: string;
  text: string;
  indentation: number;
  originalIndex: number;
  isTitle?: boolean;
  manualPrefix?: string | null;
}

export interface GameState {
  nodes: OutlineNode[];
  currentIndex: number;
  score: number;
  results: NodeResult[];
  status: "idle" | "memorizing" | "recalling" | "finished";
  level: number; // 1 = 10s, 2 = 8s, etc.
}

export interface NodeResult {
  nodeId: string;
  userInput: string;
  accuracy: number;
  timeTaken: number;
  score: number;
}

// Simple Levenshtein implementation to avoid import issues
const levenshteinDistance = (a: string, b: string): number => {
  const matrix = [];

  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) == a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          Math.min(
            matrix[i][j - 1] + 1, // insertion
            matrix[i - 1][j] + 1 // deletion
          )
        );
      }
    }
  }

  return matrix[b.length][a.length];
};

export const parseOutline = (text: string): OutlineNode[] => {
  // Normalize line endings to \n to handle various file formats (Windows, old Mac, etc.)
  const normalizedText = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  
  const lines = normalizedText.split("\n")
    .map(line => line.trimEnd()) // Keep leading whitespace for indentation but clean trailing
    .filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];

  // Check if first line starts with a Roman numeral pattern (e.g., "I.", "IV.", "X.")
  const firstLine = lines[0].trim();
  const romanPattern = /^[IVXLCDM]+\./i;
  
  // Calculate indentation for the first line to check for title
  const firstLineTabs = lines[0].match(/^(\t*)/)?.[1].length || 0;
  const firstLineSpaces = lines[0].match(/^( *)/)?.[1].length || 0;
  const firstLineIndent = firstLineTabs > 0 ? firstLineTabs : Math.floor(firstLineSpaces / 4);
  
  const hasTitle = !romanPattern.test(firstLine) && firstLineIndent === 0;

  return lines.map((line, index) => {
    // Calculate indentation (number of tabs at start or 4 spaces)
    const tabMatch = line.match(/^(\t*)/);
    let indentation = tabMatch ? tabMatch[1].length : 0;
    
    if (indentation === 0) {
      const spaceMatch = line.match(/^( *)/);
      if (spaceMatch) {
        indentation = Math.floor(spaceMatch[1].length / 4);
      }
    }

    // Handle mammoth / docx style numbering: "1. Item", "1.1 Item", "I. Item"
    // Extract manual prefix if it exists (e.g., "I.", "A.", "1.", "1.1.", "a.")
    // Note: We need to distinguish between Roman numerals and alphabetic letters carefully
    // Single letters like C, L, D, M could be Roman numerals but are more commonly part of A-Z sequences
    const prefixMatch = line.trim().match(/^([IVXLCDM]+\.|[A-Z]\.|\d+(\.\d+)*\.?|[a-z]\.)\s+(.*)/);
    const manualPrefix = prefixMatch ? prefixMatch[1] : null;
    const cleanText = prefixMatch ? prefixMatch[3] : line.trim();
    
    // Auto-detect indentation from manual prefix if no physical indentation exists
    if (indentation === 0 && manualPrefix) {
      // Common Roman numerals used in outlines: I, II, III, IV, V, VI, VII, VIII, IX, X, XI, XII, etc.
      // Single letters I, V, X are ambiguous but commonly Roman in outlines
      // Single letters C, D, L, M are rarely used as Roman numerals alone in outlines
      const isLikelyRomanNumeral = /^(I{1,3}|IV|V|VI{0,3}|IX|X{1,3}|XI{1,3}|XII|XIII|XIV|XV)\.$/.test(manualPrefix);
      
      if (isLikelyRomanNumeral) {
        indentation = 0;
      } else if (/^[A-Z]\.$/.test(manualPrefix)) {
        // Single capital letter (A., B., C., D., etc.) - treat as level 1
        indentation = 1;
      } else if (/^\d+\.$/.test(manualPrefix)) {
        indentation = 2;
      } else if (/^[a-z]\.$/.test(manualPrefix)) {
        indentation = 3;
      }
    }

    return {
      id: `node-${index}`,
      text: cleanText,
      indentation,
      originalIndex: index,
      isTitle: hasTitle && index === 0,
      manualPrefix: manualPrefix,
    };
  });
};

export const calculateScore = (target: string, input: string, timeTakenMs: number, maxTimeMs: number): { score: number; accuracy: number } => {
  // Remove the prefix (e.g., "I. ", "A. ", "1. ", "a. ") from the target before comparing
  // but only if it's not a title.
  // Note: The getPrefix function in the UI handles the visual prefix.
  // The actual node.text might already contain it if the user pasted it with prefixes.
  // We want to be lenient and compare just the core content.
  const cleanTarget = target.replace(/^[IVXLCDM]+\.\s*|^[A-Z]\.\s*|^\d+\.\s*|^[a-z]\.\s*/i, "").trim();
  const cleanInput = input.replace(/^[IVXLCDM]+\.\s*|^[A-Z]\.\s*|^\d+\.\s*|^[a-z]\.\s*/i, "").trim();

  const distance = levenshteinDistance(cleanTarget.toLowerCase(), cleanInput.toLowerCase());
  const maxLength = Math.max(cleanTarget.length, cleanInput.length);
  
  // Prevent divide by zero for empty strings
  if (maxLength === 0) return { score: 100, accuracy: 100 };

  const accuracy = Math.max(0, ((maxLength - distance) / maxLength) * 100);
  
  // Time bonus: 20% of score is based on speed.
  const timeRatio = Math.min(1, Math.max(0, 1 - (timeTakenMs / (maxTimeMs * 1.5))));
  const timeBonus = timeRatio * 20; 

  // Weighted score calculation
  const weightedScore = (accuracy * 8) + (timeBonus * 10);
  
  // High score logic: To get 100,000 total, each node must be 100% accuracy.
  // We'll return the raw weighted score, but the final calculation in Gameplay will normalize it.
  return {
    score: Math.round(weightedScore),
    accuracy: Math.round(accuracy),
  };
};

export const getMemorizeTimeForLevel = (level: number, textLength: number): number => {
  // Level 1: 10s base.
  // Level 2: 8s
  // Level 3: 6s
  // Level 4: 4s
  // Level 5: 2s (Hard!)
  const baseTime = Math.max(2000, 12000 - (level * 2000));
  return baseTime;
};
