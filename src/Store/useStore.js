import { create } from 'zustand';
import { generateMockGraph, propagateShock } from '../Logic/GraphEngine';

const useStore = create((set, get) => ({
    nodes: {},
    edges: [],
    selectedNode: null,
    hoveredNode: null,

    // Event State
    activeEvent: null,
    affectedNodes: new Set(),

    // Simulation
    isPlaying: true,
    simulationSpeed: 1.0,

    // Camera / Interaction
    isAutoRotating: true,
    toggleAutoRotate: () => set((state) => ({ isAutoRotating: !state.isAutoRotating })),

    // Wave Motion
    isWaveAnimating: true,
    toggleWaveAnimation: () => set((state) => ({ isWaveAnimating: !state.isWaveAnimating })),

    initGraph: () => {
        const { nodes, edges } = generateMockGraph();
        set({ nodes, edges });
    },

    selectNode: (nodeId) => set({ selectedNode: nodeId }),
    setHoveredNode: (nodeId) => set({ hoveredNode: nodeId }),

    triggerEvent: (eventText) => {
        const { nodes, edges } = get();

        // Simple keyword matching for demo
        let targetId = null;
        let impact = 0;
        let description = "Market volatility detected.";

        const lower = eventText.toLowerCase();

        if (lower.includes('oil')) {
            targetId = 'com_oil';
            impact = 20.0;
            description = "Supply chain disruption in energy sector. Crude Oil spikes, impacting energy majors.";
        }
        else if (lower.includes('tech')) {
            targetId = 'sec_tech';
            impact = 15.0;
            description = "Breakthrough in AI efficiency. Tech sector surges, reducing costs for adopters.";
        }
        else if (lower.includes('nvidia')) {
            targetId = 'cmp_nvda';
            impact = 30.0;
            description = "Earnings beat expectations. NVIDIA leads semiconductor rally.";
        }
        else if (lower.includes('crash')) {
            targetId = 'sec_finance';
            impact = -50.0;
            description = "Liquidity crisis fears. Financial sector hit hard, contagion risks high.";
        }
        else {
            const keys = Object.keys(nodes);
            targetId = keys[Math.floor(Math.random() * keys.length)];
            impact = (Math.random() - 0.5) * 40.0;
            description = `Unforeseen trading activity on ${nodes[targetId].name}.`;
        }

        if (targetId) {
            const affected = propagateShock(nodes, edges, targetId, impact);

            set({
                activeEvent: {
                    title: eventText,
                    description: description,
                    timestamp: Date.now()
                },
                affectedNodes: affected
            });
            // No timeout - manual exit only
        }
    },

    clearEvent: () => {
        // Reset graph state
        const { nodes } = get();

        // Reset nodes to base state (simple reset)
        // Ideally we would want to smooth lerp back, but for now we snap/drift back
        // propagateShock adds momentum. 
        // We can zero out momentum and excessive volatility

        Object.values(nodes).forEach(node => {
            if (node.reset) node.reset();
            else {
                // Fallback if class update didn't propagate hmr
                node.basePrice = node.originalBasePrice || node.price;
            }
        });

        set({ activeEvent: null, affectedNodes: new Set() });
    },

    stepSimulation: (dt) => {
        const { nodes, isPlaying } = get();
        if (!isPlaying) return;

        Object.values(nodes).forEach(node => {
            node.update(dt);
        });

        const { edges } = get();
        edges.forEach(edge => {
            if (edge.pulse > 0) edge.pulse = Math.max(0, edge.pulse - 2.0 * dt);
        });
    }
}));

export default useStore;
