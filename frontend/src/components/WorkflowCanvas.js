import React, { useState, useCallback, useEffect, useRef } from "react";
import ReactFlow, {
  Controls,
  Background,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  ReactFlowProvider,
  BackgroundVariant,
} from "reactflow";
import "reactflow/dist/style.css";
import { nodeTypes, fetchNodeSchemas, getNodeSchema, getPaletteItems, createNodeData } from "./nodes/index.js";

let nodeIdCounter = 0;
function newNodeId() {
  return `step_${++nodeIdCounter}_${Date.now().toString().slice(-4)}`;
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

const NODE_DOTS = {
  coc_trigger:              "#f59e0b",
  coc_locate_collectors:    "#c026d3",
  coc_check_collector_full: "#0284c7",
  coc_harvest_elixir:       "#9333ea",
  coc_delay:                "#d97706",
  coc_repeat:               "#0891b2",
  logger:                   "#64748b",
};

const NOCODE_CATEGORIES = {
  coc_trigger:              "1. Triggers",
  coc_locate_collectors:    "2. Village Scanners",
  coc_check_collector_full: "3. Smart Conditions",
  coc_harvest_elixir:       "4. Village Actions",
  coc_delay:                "5. Timers & Loops",
  coc_repeat:               "5. Timers & Loops",
};

function cleanGraphForSave(workflowGraph, currentNodes, currentEdges) {
  const cleanedNodes = currentNodes.map((n) => ({
    id: n.id,
    type: n.data?.nodeName || n.type,
    position: n.position,
    data: {
      params: n.data?.params || {},
      nodeName: n.data?.nodeName || n.type,
      displayName: n.data?.displayName,
      outputs: n.data?.outputs,
      hasTarget: n.data?.hasTarget,
      hasSource: n.data?.hasSource,
    },
  }));
  return { ...(workflowGraph || {}), nodes: cleanedNodes, edges: currentEdges };
}

function Canvas({ workflow, nodeStatuses = {}, onSave, onGraphChange }) {
  const reactFlowWrapper = useRef(null);
  const [reactFlowInstance, setReactFlowInstance] = useState(null);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [palette, setPalette] = useState([]);
  const [schemasLoaded, setSchemasLoaded] = useState(false);
  const [search, setSearch] = useState("");
  const [isPaletteOpen, setIsPaletteOpen] = useState(true);

  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const historyRef = useRef({ past: [], future: [] });
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const edgesRef = useRef(edges);
  edgesRef.current = edges;
  const hydratingRef = useRef(false);

  const takeSnapshot = useCallback(() => {
    const past = historyRef.current.past;
    past.push({ nodes: deepClone(nodesRef.current), edges: deepClone(edgesRef.current) });
    if (past.length > 100) past.shift();
    historyRef.current.future = [];
    setCanUndo(true);
    setCanRedo(false);
  }, []);

  const undo = useCallback(() => {
    const prev = historyRef.current.past.pop();
    if (!prev) return;
    historyRef.current.future.push({ nodes: deepClone(nodesRef.current), edges: deepClone(edgesRef.current) });
    setNodes(prev.nodes);
    setEdges(prev.edges);
    setCanUndo(historyRef.current.past.length > 0);
    setCanRedo(true);
  }, [setNodes, setEdges]);

  const redo = useCallback(() => {
    const next = historyRef.current.future.pop();
    if (!next) return;
    historyRef.current.past.push({ nodes: deepClone(nodesRef.current), edges: deepClone(edgesRef.current) });
    setNodes(next.nodes);
    setEdges(next.edges);
    setCanRedo(historyRef.current.future.length > 0);
    setCanUndo(true);
  }, [setNodes, setEdges]);

  const makeParamChange = useCallback(() => {
    return (nodeId, nodeName, field, value) => {
      takeSnapshot();
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId
            ? { ...n, data: { ...n.data, params: { ...n.data.params, [field]: value } } }
            : n
        )
      );
    };
  }, [takeSnapshot, setNodes]);

  const onNodesChangeWrapped = useCallback(
    (changes) => {
      if (changes.some((c) => c.type === "remove")) takeSnapshot();
      onNodesChange(changes);
    },
    [onNodesChange, takeSnapshot]
  );

  const onEdgesChangeWrapped = useCallback(
    (changes) => {
      if (changes.some((c) => c.type === "remove")) takeSnapshot();
      onEdgesChange(changes);
    },
    [onEdgesChange, takeSnapshot]
  );

  const onNodeDragStop = useCallback(() => {
    takeSnapshot();
  }, [takeSnapshot]);

  const onConnect = useCallback(
    (params) => {
      takeSnapshot();
      setEdges((eds) => addEdge({ ...params, animated: true }, eds));
    },
    [setEdges, takeSnapshot]
  );

  const onDragOver = useCallback((event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }, []);

  const onDrop = useCallback(
    (event) => {
      event.preventDefault();
      const type = event.dataTransfer.getData("application/reactflow");
      if (!type || !reactFlowInstance) return;

      const schema = getNodeSchema(type);
      if (!schema) return;

      const position = reactFlowInstance.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      takeSnapshot();
      const nodeId = newNodeId();
      const newNode = {
        id: nodeId,
        type: "__integration",
        position,
        data: {
          ...createNodeData(schema),
          onParamChange: makeParamChange(),
        },
      };

      setNodes((nds) => nds.concat(newNode));
    },
    [reactFlowInstance, setNodes, takeSnapshot, makeParamChange]
  );

  const save = useCallback(() => {
    onSave(cleanGraphForSave(workflow?.graph, nodesRef.current, edgesRef.current));
  }, [onSave, workflow?.graph]);

  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault();
        save();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === "y" || (e.key === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [undo, redo, save]);

  useEffect(() => {
    fetchNodeSchemas().then(() => {
      setPalette(getPaletteItems());
      setSchemasLoaded(true);
    });
  }, []);

  // Load workflow graph into ReactFlow when workflow switches or resets
  useEffect(() => {
    if (schemasLoaded && workflow?.graph) {
      hydratingRef.current = true;
      const graph = workflow.graph;
      const availableSteps = (graph.nodes || []).map((n) => ({
        id: n.id,
        label: n.data?.displayName || n.type,
      }));
      const loadedNodes = (graph.nodes || []).map((n) => {
        const typeKey = n.data?.nodeName || n.type;
        const schema = getNodeSchema(typeKey);
        return {
          ...n,
          type: "__integration",
          data: {
            ...(n.data || {}),
            nodeName: typeKey,
            displayName: n.data?.displayName || schema?.displayName || typeKey,
            actions: schema?.actions || n.data?.actions || [],
            credentials: schema?.credentials || [],
            outputs: schema?.outputs || n.data?.outputs || ["out"],
            hasTarget: schema ? schema.hasTarget : n.data?.hasTarget !== false,
            hasSource: schema ? schema.hasSource : n.data?.hasSource !== false,
            availableSteps,
            onParamChange: makeParamChange(),
          },
        };
      });
      historyRef.current = { past: [], future: [] };
      setCanUndo(false);
      setCanRedo(false);
      setNodes(loadedNodes);
      setEdges(graph.edges || []);
      setTimeout(() => {
        hydratingRef.current = false;
      }, 50);
    }
  }, [schemasLoaded, workflow?.id, workflow?._reloadKey]);

  // Keep parent WorkflowStudio graph in sync with canvas edits (add/remove/connect/params)
  useEffect(() => {
    if (!schemasLoaded || hydratingRef.current || !onGraphChange) return;
    onGraphChange(cleanGraphForSave(workflow?.graph, nodes, edges));
  }, [nodes, edges, schemasLoaded]);

  // Apply live execution statuses + step list for dropdowns
  useEffect(() => {
    setNodes((nds) => {
      const availableSteps = nds.map((item) => ({
        id: item.id,
        label: item.data?.displayName || item.data?.nodeName || item.id,
      }));
      return nds.map((n) => {
        const st = nodeStatuses[n.id];
        return {
          ...n,
          data: {
            ...n.data,
            availableSteps,
            executionStatus: st?.status || null,
            recovered: Boolean(st?.recovered),
          },
        };
      });
    });
  }, [nodeStatuses, setNodes]);

  // Show only No-Code Clash building blocks in palette
  const clashPalette = palette.filter((item) => item.type.startsWith("coc_"));
  const filteredPalette = clashPalette.filter(
    (item) => search === "" || item.label.toLowerCase().includes(search.toLowerCase())
  );
  const grouped = filteredPalette.reduce((acc, item) => {
    const cat = NOCODE_CATEGORIES[item.type] || "Other";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(item);
    return acc;
  }, {});
  const categoryOrder = [
    "1. Triggers",
    "2. Village Scanners",
    "3. Smart Conditions",
    "4. Village Actions",
    "5. Timers & Loops",
  ];

  return (
    <div style={{ width: "100%", height: "100%", position: "relative", display: "flex" }}>
      {/* No-Code Block Palette */}
      <div className="palette-bar clash-palette">
        <div
          className="palette-toggle"
          onClick={() => setIsPaletteOpen(!isPaletteOpen)}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            cursor: "pointer",
            fontWeight: 800,
            fontSize: 13,
            fontFamily: "'Clash Headline', 'Clash Text', sans-serif",
            color: "#8c4a1c",
            padding: "4px 4px",
            userSelect: "none",
          }}
        >
          {isPaletteOpen ? "▼ Drag Blocks to Canvas" : "▶ Blocks"}
        </div>

        {isPaletteOpen && (
          <>
            <input
              type="text"
              placeholder="🔍 Search blocks..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: "100%",
                background: "#fffdf8",
                border: "1.5px solid #dec29f",
                borderRadius: "8px",
                color: "#3b2314",
                padding: "6px 10px",
                fontSize: 12,
                marginBottom: 6,
                marginTop: 8,
              }}
            />

            {categoryOrder.map((cat) => {
              const items = grouped[cat];
              if (!items?.length) return null;
              return (
                <React.Fragment key={cat}>
                  <div className="palette-label">{cat}</div>
                  {items.map((item) => (
                    <div
                      key={item.type}
                      className="palette-node"
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData("application/reactflow", item.type);
                        event.dataTransfer.effectAllowed = "move";
                      }}
                    >
                      <div
                        className="palette-node-dot"
                        style={{ background: NODE_DOTS[item.type] || "#4b5563" }}
                      />
                      {item.label}
                    </div>
                  ))}
                </React.Fragment>
              );
            })}
          </>
        )}
      </div>

      {/* Floating Toolbar */}
      <div className="canvas-toolbar">
        <button className="btn btn-ghost" onClick={undo} disabled={!canUndo} title="Undo">
          ↩
        </button>
        <button className="btn btn-ghost" onClick={redo} disabled={!canRedo} title="Redo">
          ↪
        </button>
        <div className="canvas-toolbar-sep" />
        <button className="clash-btn clash-btn-gold" style={{ padding: "5px 12px", fontSize: 12 }} onClick={save}>
          💾 Save Design
        </button>
      </div>

      {/* ReactFlow Canvas */}
      <div style={{ flex: 1, height: "100%" }}>
        <ReactFlow
          ref={reactFlowWrapper}
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChangeWrapped}
          onEdgesChange={onEdgesChangeWrapped}
          onNodeDragStop={onNodeDragStop}
          onConnect={onConnect}
          onInit={setReactFlowInstance}
          onDrop={onDrop}
          onDragOver={onDragOver}
          nodeTypes={nodeTypes}
          fitView
          deleteKeyCode={["Backspace", "Delete"]}
          proOptions={{ hideAttribution: true }}
        >
          <Controls position="bottom-right" />
          <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} color="rgba(138, 88, 42, 0.18)" />
          <MiniMap
            nodeColor={(n) => NODE_DOTS[n.data?.nodeName] || "#b08968"}
            maskColor="rgba(244, 226, 200, 0.65)"
            style={{
              background: "#fffaf2",
              border: "1.5px solid #dcc09e",
              borderRadius: "10px",
            }}
            position="bottom-left"
          />
        </ReactFlow>
      </div>
    </div>
  );
}

export default function WorkflowCanvas(props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
