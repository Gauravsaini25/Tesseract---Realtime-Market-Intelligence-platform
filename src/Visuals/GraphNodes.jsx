import React, { useRef, useMemo, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import useStore from '../Store/useStore';
import { Html } from '@react-three/drei';

// Must match the vertex shader in WaveGrid.jsx
const getWaveHeightAt = (x, z, time, nodes, isWaveAnimating) => {
    const t = isWaveAnimating ? time : 0;
    let wave = 0;
    wave += Math.sin(x * 0.15 + t * 1.2) * Math.cos(z * 0.1 + t * 0.8) * 1.5;
    wave += Math.sin(x * 0.08 - t * 0.5) * 0.8;
    wave += Math.cos(z * 0.12 + t * 0.3) * 0.6;

    const k = 0.12;
    const MAX_NODES = 20;
    const nodeList = Object.values(nodes);

    let peaks = 0;
    for (let i = 0; i < nodeList.length && i < MAX_NODES; i++) {
        const n = nodeList[i];
        const dx = x - n.position.x;
        const dz = z - n.position.z;
        const distSq = dx * dx + dz * dz;
        let h = 6.0 + n.currentHeight * 3.0;
        if (h < 1.0) h = 1.0;
        peaks += h * Math.exp(-k * distSq);
    }
    return (wave + peaks) - 5.0;
};

// Find nearest node to a world XZ point
const findNearestNode = (worldX, worldZ, nodeList, maxDist = 8.0) => {
    let nearest = null;
    let minDist = maxDist;
    for (const node of nodeList) {
        const dx = worldX - node.position.x;
        const dz = worldZ - node.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < minDist) {
            minDist = dist;
            nearest = node;
        }
    }
    return nearest;
};

// Tooltip that tracks node position without React re-renders
const TrackingTooltip = ({ node, isAffected }) => {
    const groupRef = useRef();

    useFrame(() => {
        if (groupRef.current && node.visualPos) {
            const yOffset = isAffected ? 3.0 : 2.0;
            groupRef.current.position.set(
                node.visualPos.x,
                node.visualPos.y + yOffset,
                node.visualPos.z
            );
        }
    });

    return (
        <group ref={groupRef}>
            <Html center style={{ pointerEvents: 'none' }}>
                <div style={{
                    background: isAffected ? 'rgba(0, 30, 60, 0.9)' : 'rgba(0,0,0,0.85)',
                    backdropFilter: 'blur(10px)',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: isAffected ? '1px solid rgba(255, 51, 51, 0.8)' : '1px solid rgba(0,243,255,0.6)',
                    color: 'white',
                    fontFamily: "'Inter', sans-serif",
                    fontSize: '12px',
                    pointerEvents: 'none',
                    whiteSpace: 'nowrap',
                    textAlign: 'center',
                    boxShadow: isAffected
                        ? '0 0 20px rgba(255, 50, 50, 0.4)'
                        : '0 0 15px rgba(0, 243, 255, 0.2)',
                    userSelect: 'none',
                    minWidth: '100px'
                }}>
                    <div style={{
                        fontWeight: 'bold',
                        color: node.currentHeight < 0 ? '#ff3333' : '#00f3ff',
                        marginBottom: '4px',
                        fontSize: '13px'
                    }}>
                        {node.name}
                    </div>
                    <div style={{ fontFamily: 'monospace', marginBottom: '2px' }}>
                        ${node.price.toFixed(2)}
                    </div>
                    <div style={{
                        color: node.currentHeight >= 0 ? '#4ade80' : '#ff3333',
                        fontSize: '11px',
                        fontWeight: 'bold'
                    }}>
                        {node.currentHeight >= 0 ? '▲' : '▼'} {(Math.abs(node.currentHeight) * 10).toFixed(2)}%
                    </div>
                </div>
            </Html>
        </group>
    );
};

const GraphNodes = () => {
    const nodes = useStore((state) => state.nodes);
    const setHoveredNode = useStore((state) => state.setHoveredNode);
    const hoveredNode = useStore((state) => state.hoveredNode);
    const selectNode = useStore((state) => state.selectNode);
    const affectedNodes = useStore((state) => state.affectedNodes);
    const isWaveAnimating = useStore((state) => state.isWaveAnimating);

    const nodeList = useMemo(() => Object.values(nodes), [nodes]);

    // Update visual positions every frame
    useFrame((state) => {
        const time = state.clock.getElapsedTime() * 0.3;
        nodeList.forEach((node) => {
            const waveY = getWaveHeightAt(node.position.x, node.position.z, time, nodes, isWaveAnimating);
            node.visualPos = new THREE.Vector3(node.position.x, waveY, node.position.z);
        });
    });

    // Handle pointer move on the wave mesh — find nearest node
    const handlePointerMove = useCallback((e) => {
        e.stopPropagation();
        const point = e.point; // World-space intersection point
        const nearest = findNearestNode(point.x, point.z, nodeList);
        if (nearest) {
            setHoveredNode(nearest.id);
        }
    }, [nodeList, setHoveredNode]);

    const handlePointerOut = useCallback(() => {
        setHoveredNode(null);
    }, [setHoveredNode]);

    const handleClick = useCallback((e) => {
        e.stopPropagation();
        const point = e.point;
        const nearest = findNearestNode(point.x, point.z, nodeList);
        if (nearest) {
            selectNode(nearest.id);
        }
    }, [nodeList, selectNode]);

    return (
        <group>
            {/* Tooltips for hovered and affected nodes */}
            {nodeList.map((node) => {
                const isHovered = hoveredNode === node.id;
                const isAffected = affectedNodes.has(node.id);

                if (!isHovered && !isAffected) return null;

                return (
                    <TrackingTooltip
                        key={node.id}
                        node={node}
                        isAffected={isAffected}
                    />
                );
            })}
        </group>
    );
};

// Export the hover handlers so WaveGrid can use them
export { findNearestNode };
export default GraphNodes;
