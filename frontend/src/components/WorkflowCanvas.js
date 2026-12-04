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
  return `node_${++nodeIdCounter}_${Date.now()}`;
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

const NODE_CATEGORIES = {
  trigger: "Triggers",
  telegram_trigger: "Triggers",
  slack_trigger: "Triggers",
  email_trigger: "Triggers",
  http: "Actions",
  email: "Actions",
  telegram: "Actions",
  slack: "Actions",
  vuln_scanner: "Integrations",
  ai: "Integrations",
  google_drive: "Integrations",
  google_calendar: "Integrations",
  google_sheets: "Integrations",
  logger: "Utilities",
};

const NODE_DOTS = {
  trigger:          "#7c3aed",
  telegram_trigger: "#1a7abf",
  slack_trigger:    "#4a154b",
  email_trigger:    "#ea580c",
  telegram:         "#229ed9",
  http:             "#0891b2",
  email:            "#ea580c",
  slack:            "#4a154b",
  logger:           "#374151",
  vuln_scanner:     "#dc2626",
  ai:               "#059669",
  google_drive:     "#4285F4",
  google_calendar:  "#34A853",
  google_sheets:    "#0F9D58",
};

function Canvas({ workflow, onSave }) {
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
  }, [takeSnapshot]);

  const onNodesChangeWrapped = useCallback((changes) => {
    if (changes.some((c) => c.type === "remove")) takeSnapshot();
    onNodesChange(changes);
  }, [onNodesChange, takeSnapshot]);

  const onEdgesChangeWrapped = useCallback((changes) => {
    if (changes.some((c) => c.type === "remove")) takeSnapshot();
    onEdgesChange(changes);
  }, [onEdgesChange, takeSnapshot]);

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
          onParamChange: (nId, nodeName, field, value) => {
            takeSnapshot();
            setNodes((nds) =>
              nds.map((n) =>
                n.id === nId
                  ? { ...n, data: { ...n.data, params: { ...n.data.params, [field]: value } } }
                  : n
              )
            );
          },
        },
      };

      setNodes((nds) => nds.concat(newNode));
    },
    [reactFlowInstance, setNodes, takeSnapshot]
  );

  const save = useCallback(() => {
    if (reactFlowInstance) {
      const graph = reactFlowInstance.toObject();
      const cleanedNodes = graph.nodes.map((n) => ({
        ...n,
        type: n.data?.nodeName || n.type,
        data: {
          params: n.data.params,
          nodeName: n.data.nodeName,
          displayName: n.data.displayName,
          hasTarget: n.data.hasTarget,
          hasSource: n.data.hasSource,
        },
      }));
      onSave({ nodes: cleanedNodes, edges: graph.edges });
    }
  }, [reactFlowInstance, onSave]);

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

  useEffect(() => {
    if (schemasLoaded && workflow?.graph) {
      const graph = workflow.graph;
      const loadedNodes = (graph.nodes || []).map((n) => {
        if (n.type === "__integration" || !n.type) return n;
        const schema = getNodeSchema(n.type);
        if (schema) {
          return {
            ...n,
            type: "__integration",
            data: {
              ...n.data,
              nodeName: n.type,
              displayName: schema.displayName,
              actions: schema.actions,
              credentials: schema.credentials,
              hasTarget: schema.hasTarget,
              hasSource: schema.hasSource,
              onParamChange: makeParamChange(),
            },
          };
        }
        return n;
      });
      historyRef.current = { past: [], future: [] };
      setCanUndo(false);
      setCanRedo(false);
      setNodes(loadedNodes);
      setEdges(graph.edges || []);
    }
  }, [schemasLoaded, workflow?.id]);

  // Group palette by category
  const filteredPalette = palette.filter((item) =>
    search === "" || item.label.toLowerCase().includes(search.toLowerCase())
  );
  const grouped = filteredPalette.reduce((acc, item) => {
    const cat = NODE_CATEGORIES[item.type] || "Other";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(item);
    return acc;
  }, {});
  const categoryOrder = ["Triggers", "Actions", "Integrations", "Utilities", "Other"];

  return (
    <div style={{ width: "100%", height: "100%", position: "relative", display: "flex" }}>

      {/* ── Node Palette ── */}
      <div className="palette-bar">
        <div
          className="palette-toggle"
          onClick={() => setIsPaletteOpen(!isPaletteOpen)}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            cursor: "pointer",
            fontWeight: 600,
            fontSize: 12,
            color: "var(--text-secondary)",
            padding: "2px 4px",
            userSelect: "none"
          }}
          title="Toggle Nodes Palette"
        >
          {isPaletteOpen ? "▼ Nodes" : "▶ Nodes"}
        </div>

        {isPaletteOpen && (
          <>
            <input
              type="text"
              placeholder="🔍 Search nodes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: "100%",
                background: "var(--bg-base)",
                border: "1px solid var(--border-default)",
                borderRadius: "var(--radius-sm)",
                color: "var(--text-primary)",
                padding: "5px 8px",
                fontSize: 12,
                fontFamily: "Inter, sans-serif",
                marginBottom: 4,
                marginTop: 8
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

      {/* ── Floating Toolbar ── */}
      <div className="canvas-toolbar">
        <button
          className="btn btn-ghost"
          onClick={undo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
        >
          ↩
        </button>
        <button
          className="btn btn-ghost"
          onClick={redo}
          disabled={!canRedo}
          title="Redo (Ctrl+Shift+Z)"
        >
          ↪
        </button>
        <div className="canvas-toolbar-sep" />
        <button
          className="btn btn-success"
          onClick={save}
          title="Save Workspace (Ctrl+S)"
        >
          💾 Save
        </button>
      </div>

      {/* ── Canvas ── */}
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
          <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="rgba(255,255,255,0.05)" />
          <MiniMap
            nodeColor={(n) => NODE_DOTS[n.data?.nodeName] || "#4b5563"}
            maskColor="rgba(0,0,0,0.7)"
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border-default)",
              borderRadius: "var(--radius-sm)",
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
