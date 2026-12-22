"use client";

import { useMemo } from "react";
import type { ContractClause, UnfoldingGraphEdge, UnfoldingGraphNode } from "@/types/caliper";

interface UnfoldingGraphSvgProps {
  nodes: UnfoldingGraphNode[];
  edges: UnfoldingGraphEdge[];
  clauses: ContractClause[];
  activeClauseId: string | null;
  onSelectClause: (clauseId: string) => void;
}

export function UnfoldingGraphSvg({
  nodes,
  edges,
  clauses,
  activeClauseId,
  onSelectClause,
}: UnfoldingGraphSvgProps) {
  const activeClause = useMemo(
    () => clauses.find((c) => c.id === activeClauseId) ?? null,
    [clauses, activeClauseId]
  );

  const layout = useMemo(() => {
    const leftNodes = nodes.filter((n) => n.kind === "param" || n.kind === "spec" || n.kind === "fn");
    const rightNodes = nodes.filter((n) => n.kind === "theorem");

    const rowGap = 28;
    const height = Math.max(leftNodes.length, rightNodes.length) * rowGap + 24;
    const coords = new Map<string, { x: number; y: number }>();

    leftNodes.forEach((n, idx) => {
      coords.set(n.id, { x: 8, y: 14 + idx * rowGap });
    });
    rightNodes.forEach((n, idx) => {
      coords.set(n.id, { x: 162, y: 14 + idx * rowGap });
    });

    return { leftNodes, rightNodes, height, coords };
  }, [nodes]);

  const activeThmId = activeClause ? `thm:${activeClause.theorem}` : null;

  return (
    <div className="overflow-x-auto border border-[#C7CDC5] bg-[#EAECE8]/65 p-1.5">
      <svg
        width="312"
        height={layout.height}
        viewBox={`0 0 312 ${layout.height}`}
        className="block w-full"
        role="img"
        aria-label="Contract unfolding and proof dependency graph"
      >
        {/* Connectors */}
        {edges.map((edge, idx) => {
          const a = layout.coords.get(edge.from);
          const b = layout.coords.get(edge.to);
          if (!a || !b) return null;
          const isHighlighted = activeThmId === edge.to;
          const x1 = a.x + 124;
          const y1 = a.y + 10;
          const x2 = b.x;
          const y2 = b.y + 10;
          const midX = (x1 + x2) / 2;
          return (
            <path
              key={`${edge.from}-${edge.to}-${idx}`}
              d={`M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`}
              fill="none"
              stroke={isHighlighted ? "#1E4D7B" : "#A6AFA5"}
              strokeWidth={isHighlighted ? 1.5 : 0.9}
              strokeOpacity={isHighlighted ? 1 : 0.65}
            />
          );
        })}

        {/* Left column: Params, Specs, Functions */}
        {layout.leftNodes.map((node) => {
          const pt = layout.coords.get(node.id);
          if (!pt) return null;
          const isConnected =
            activeThmId !== null &&
            edges.some((e) => e.from === node.id && e.to === activeThmId);
          return (
            <g key={node.id} transform={`translate(${pt.x}, ${pt.y})`}>
              <rect
                width="124"
                height="20"
                fill={isConnected ? "#DCE6F0" : "#F5F6F3"}
                stroke={isConnected ? "#1E4D7B" : "#C7CDC5"}
                strokeWidth={isConnected ? 1.2 : 1}
              />
              <rect
                width="3"
                height="20"
                fill={
                  node.kind === "param"
                    ? "#8E5B13"
                    : node.kind === "fn"
                      ? "#1E4D7B"
                      : "#525B62"
                }
              />
              <text
                x="8"
                y="13"
                fontSize="9.5"
                fontFamily="var(--font-ibm-plex-mono), monospace"
                fill="#161A1D"
              >
                {node.label.length > 17 ? `${node.label.slice(0, 16)}…` : node.label}
              </text>
            </g>
          );
        })}

        {/* Right column: Proved Theorems */}
        {layout.rightNodes.map((node) => {
          const pt = layout.coords.get(node.id);
          if (!pt) return null;
          const isActive = activeThmId === node.id;
          const clause = clauses.find((c) => `thm:${c.theorem}` === node.id);
          return (
            <g
              key={node.id}
              transform={`translate(${pt.x}, ${pt.y})`}
              onClick={() => clause && onSelectClause(clause.id)}
              className="cursor-pointer"
            >
              <rect
                width="142"
                height="20"
                fill={isActive ? "#1E4D7B" : "#F5F6F3"}
                stroke={isActive ? "#1E4D7B" : "#C7CDC5"}
                strokeWidth="1"
              />
              <rect
                width="3"
                height="20"
                fill={isActive ? "#F5F6F3" : "#1D6342"}
              />
              <text
                x="8"
                y="13"
                fontSize="9.5"
                fontFamily="var(--font-ibm-plex-mono), monospace"
                fill={isActive ? "#F5F6F3" : "#161A1D"}
              >
                {node.label.length > 20 ? `${node.label.slice(0, 19)}…` : node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
