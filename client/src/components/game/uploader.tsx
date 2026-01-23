import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { parseOutline, OutlineNode } from "@/lib/game-logic";
import { Play, FileText, Upload, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface UploaderProps {
  onStart: (nodes: OutlineNode[], level: number) => void;
}

export function Uploader({ onStart }: UploaderProps) {
  const [text, setText] = useState("");
  const [level, setLevel] = useState(7);
  const [isUploading, setIsUploading] = useState(false);
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://cdnjs.buymeacoffee.com/1.0.0/widget.prod.min.js";
    script.setAttribute("data-name", "BMC-Widget");
    script.setAttribute("data-cfasync", "false");
    script.setAttribute("data-id", "WRyan");
    script.setAttribute("data-description", "Support me on Buy me a coffee!");
    script.setAttribute("data-message", "Support this project!");
    script.setAttribute("data-color", "#5F7FFF");
    script.setAttribute("data-position", "Right");
    script.setAttribute("data-x_margin", "18");
    script.setAttribute("data-y_margin", "18");
    script.async = true;
    document.body.appendChild(script);

    return () => {
      document.body.removeChild(script);
      const bmcWidget = document.getElementById("bmc-wbtn");
      if (bmcWidget) bmcWidget.remove();
    };
  }, []);

  const handleStart = () => {
    const nodes = parseOutline(text);
    if (nodes.length === 0) {
      toast({
        title: "Empty Outline",
        description: "Please enter some text or load the sample outline.",
        variant: "destructive",
      });
      return;
    }
    onStart(nodes, level);
  };

  const loadSample = async () => {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}sample-outline.txt`);
      const sampleText = await response.text();
      setText(sampleText);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load sample outline.",
        variant: "destructive",
      });
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const decoder = new TextDecoder("utf-8", { fatal: true });
      let content;
      try {
        content = decoder.decode(arrayBuffer);
        // Replace common misencoded characters from Windows-1252/Smart Quotes
        content = content.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
      } catch (e) {
        // Fallback to Windows-1252 if UTF-8 fails or has invalid sequences
        const winDecoder = new TextDecoder("windows-1252");
        content = winDecoder.decode(arrayBuffer);
        // Convert Windows-1252 smart quotes to standard ones
        content = content.replace(/\u0092/g, "'").replace(/\u0091/g, "'").replace(/\u0093/g, '"').replace(/\u0094/g, '"');
      }
      // Also handle the case where 'Õ' might have been pasted or incorrectly decoded elsewhere
      // And replace non-breaking spaces with regular spaces
      // Remove null bytes and other control characters that might cause issues
      content = content.replace(/Õ/g, "'").replace(/\u00A0/g, " ").replace(/\0/g, "");
      setText(content);
      toast({
        title: "Upload Successful",
        description: `Loaded content from ${file.name}`,
      });
    } catch (error) {
      toast({
        title: "Upload Failed",
        description: "Could not read the file. Please try a different file.",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] w-full max-w-2xl mx-auto p-4 space-y-8 animate-in fade-in zoom-in duration-500">
      <div className="text-center space-y-2">
        <h1 className="text-4xl md:text-6xl font-bold tracking-tighter text-primary font-mono glow-text">
          MEMO_FLOW
        </h1>
        <p className="text-muted-foreground font-mono text-sm md:text-base">
          // NEURAL INTERFACE READY<br/>
          // UPLOAD DATA FOR SYNCHRONIZATION
        </p>
      </div>

      <Card className="w-full p-6 bg-card/50 backdrop-blur-sm border-primary/20 shadow-lg shadow-primary/5">
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <label className="text-sm font-medium font-mono text-primary">
              &gt; INPUT_STREAM
            </label>
            <Button
              variant="ghost"
              size="sm"
              onClick={loadSample}
              className="text-xs font-mono text-muted-foreground hover:text-primary"
            >
              <FileText className="w-3 h-3 mr-2" />
              LOAD_SAMPLE_DATA
            </Button>
          </div>
          
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`> HOW TO PLAY:
1. Paste or upload your outline here
2. Pick a difficulty level below
3. Memorize each line, then type it from memory
4. Score points based on accuracy!

> DIFFICULTY LEVELS:
PROGRESSIVE LEARNING: Test by hierarchy level (95% to advance)
LEVEL 1-5: Preview time (10s → 2s)
EXPERT: No preview - pure recall

> HINT SYSTEM:
Hold SHIFT+SPACE to peek at any level (30% penalty)

> FORMATTING TIPS:
Use tabs or 4 spaces for indentation
Prefixes like I. A. 1. are auto-detected`}
            className="min-h-[300px] font-mono text-sm bg-black/40 border-primary/20 focus:border-primary/50 resize-y"
            spellCheck={false}
          />

          <div className="flex flex-col sm:flex-row gap-4 pt-4">
             <div className="flex items-center gap-2 flex-1">
                <span className="font-mono text-sm text-muted-foreground">DIFFICULTY_LEVEL:</span>
                <select 
                  value={level} 
                  onChange={(e) => setLevel(Number(e.target.value))}
                  className="bg-black/40 border border-primary/20 rounded px-2 py-1 font-mono text-sm focus:outline-none focus:border-primary text-foreground"
                >
                  <option value={7}>PROGRESSIVE LEARNING</option>
                  <option value={1}>LEVEL 1 (10s)</option>
                  <option value={2}>LEVEL 2 (8s)</option>
                  <option value={3}>LEVEL 3 (6s)</option>
                  <option value={4}>LEVEL 4 (4s)</option>
                  <option value={5}>LEVEL 5 (2s)</option>
                  <option value={6}>EXPERT (NO PREVIEW)</option>
                </select>
             </div>
            <Button 
              onClick={handleStart} 
              size="lg"
              className="w-full sm:w-auto font-mono bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Play className="w-4 h-4 mr-2" />
              INITIATE_SEQUENCE
            </Button>
          </div>
        </div>
      </Card>
      
      <div className="grid grid-cols-2 gap-4 w-full text-center text-xs font-mono text-muted-foreground opacity-50">
        <button 
          onClick={() => fileInputRef.current?.click()}
          className="flex flex-col items-center gap-1 hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
          disabled={isUploading}
        >
          <span className="block text-primary"><Upload className="w-4 h-4"/></span>
          {isUploading ? "READING..." : "UPLOAD"}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".txt"
            className="hidden"
          />
        </button>
        <div>
          <span className="block text-primary mb-1"><FileText className="w-4 h-4 mx-auto"/></span>
          RECALL
        </div>
      </div>
    </div>
  );
}
