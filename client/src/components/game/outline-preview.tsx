import { OutlineNode } from "@/lib/game-logic";
import { ScrollArea } from "@/components/ui/scroll-area";

interface OutlinePreviewProps {
  nodes: OutlineNode[];
}

const getPrefix = (indent: number, nodes: OutlineNode[], index: number) => {
  if (nodes[index].isTitle) return "";
  if (nodes[index].manualPrefix) return nodes[index].manualPrefix;
  
  let count = 0;
  const startIndex = nodes[0]?.isTitle ? 1 : 0;
  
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

export function OutlinePreview({ nodes }: OutlinePreviewProps) {
  if (nodes.length === 0) return null;

  return (
    <ScrollArea className="min-h-[250px] sm:min-h-[300px] max-h-[400px] bg-black/60 border border-primary/30 rounded-md p-4">
      <div className="space-y-1">
        {nodes.map((node, index) => (
          <div
            key={node.id}
            className="font-mono text-sm border-l-2 border-primary/30 pl-4 py-1 flex items-baseline"
          >
            <div 
              className="flex gap-2 items-baseline"
              style={{ paddingLeft: `${node.indentation * 2}rem` }}
            >
              {!node.isTitle && (
                <span className="text-primary/40 font-bold shrink-0">
                  {getPrefix(node.indentation, nodes, index)}
                </span>
              )}
              <span className={node.isTitle ? "text-lg font-bold text-primary" : "text-foreground/90"}>
                {node.text}
              </span>
            </div>
          </div>
        ))}
      </div>
    </ScrollArea>
  );
}
