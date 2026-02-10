import React, { useRef, useMemo, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import useStore from '../Store/useStore';

const MAX_NODES = 20;

// Vertex Shader: 3D Terrain with Peaks
const vertexShader = `
  uniform float uTime;
  uniform float uWaveAnimating;
  uniform vec3 uNodePositions[${MAX_NODES}];
  uniform float uNodeHeights[${MAX_NODES}];
  uniform int uNodeCount;
  
  varying float vElevation;
  varying vec2 vUv;
  varying vec3 vWorldPosition;

  void main() {
    vUv = uv;
    vec3 pos = position; 
    
    // PlaneGeometry is in XY plane. After rotation -PI/2 around X:
    // Local X -> World X, Local Y -> World -Z, Local Z -> World Y
    // So to displace UPWARD (world Y), we must displace LOCAL Z (the normal)
    
    // 1. Organic base wave motion (can be frozen)
    float t = uTime * uWaveAnimating; // Freezes when uWaveAnimating = 0
    float wave = 0.0;
    wave += sin(pos.x * 0.15 + t * 1.2) * cos(pos.y * 0.1 + t * 0.8) * 1.5;
    wave += sin(pos.x * 0.08 - t * 0.5) * 0.8;
    wave += cos(pos.y * 0.12 + t * 0.3) * 0.6;
    
    // 2. Company Peaks
    float peaks = 0.0;
    for(int i = 0; i < ${MAX_NODES}; i++) {
       if (i >= uNodeCount) break;
       vec3 localNodePos = vec3(uNodePositions[i].x, -uNodePositions[i].z, 0.0);
       float k = 0.12;
       float dx = pos.x - localNodePos.x;
       float dy = pos.y - localNodePos.y;
       float distSq = dx*dx + dy*dy;
       float h = (6.0 + uNodeHeights[i] * 3.0);
       if (h < 1.0) h = 1.0;
       peaks += h * exp(-k * distSq);
    }
    
    // Displace along local Z (normal direction) = UPWARD in world space
    pos.z += wave + peaks;
    
    float elevation = wave + peaks;
    vElevation = elevation;
    vWorldPosition = (modelMatrix * vec4(pos, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPosition, 1.0);
  }
`;

// Fragment Shader: Height-based spectral coloring + wireframe + hover highlight
const fragmentShader = `
  uniform float uTime;
  uniform vec3 uNodePositions[${MAX_NODES}];
  uniform vec3 uNodeColors[${MAX_NODES}]; 
  uniform int uNodeCount;
  uniform vec3 uHoveredPos;     // World XZ of hovered node
  uniform float uHoveredActive; // 1.0 if hovered, 0.0 if not
  
  varying float vElevation;
  varying vec2 vUv;
  varying vec3 vWorldPosition;

  void main() {
    // 1. Height-based spectral gradient
    float normalizedHeight = (vElevation + 5.0) / 15.0;
    normalizedHeight = clamp(normalizedHeight, 0.0, 1.0);
    
    vec3 deepBlue  = vec3(0.0, 0.05, 0.15);
    vec3 cyan      = vec3(0.0, 0.6, 0.8);
    vec3 teal      = vec3(0.0, 0.9, 0.7);
    vec3 pink      = vec3(0.8, 0.2, 0.6);
    vec3 hotWhite  = vec3(1.0, 0.9, 1.0);
    
    vec3 heightColor;
    if (normalizedHeight < 0.25) {
        heightColor = mix(deepBlue, cyan, normalizedHeight / 0.25);
    } else if (normalizedHeight < 0.5) {
        heightColor = mix(cyan, teal, (normalizedHeight - 0.25) / 0.25);
    } else if (normalizedHeight < 0.75) {
        heightColor = mix(teal, pink, (normalizedHeight - 0.5) / 0.25);
    } else {
        heightColor = mix(pink, hotWhite, (normalizedHeight - 0.75) / 0.25);
    }
    
    // 2. Node proximity color
    float totalInfluence = 0.0;
    vec3 peakColorAccum = vec3(0.0);
    
    for(int i = 0; i < ${MAX_NODES}; i++) {
       if (i >= uNodeCount) break;
       vec3 nPos = uNodePositions[i];
       vec3 nColor = uNodeColors[i];
       float dist = distance(vec2(vWorldPosition.x, vWorldPosition.z), vec2(nPos.x, nPos.z));
       float influence = exp(-0.06 * dist * dist);
       peakColorAccum += nColor * influence;
       totalInfluence += influence;
    }
    
    vec3 finalColor = heightColor; 
    if (totalInfluence > 0.1) {
        vec3 targetPeakColor = peakColorAccum / totalInfluence;
        float blendStrength = smoothstep(0.1, 1.0, totalInfluence);
        finalColor = mix(heightColor, targetPeakColor, blendStrength * 0.7);
        finalColor += targetPeakColor * blendStrength * 0.3;
    }
    
    // 3. Wireframe Lines
    float lineScaleX = 2.0;
    float lineScaleZ = 2.0;
    
    float lineX = abs(fract(vWorldPosition.x / lineScaleX - 0.5) - 0.5) / fwidth(vWorldPosition.x / lineScaleX);
    float lineZ = abs(fract(vWorldPosition.z / lineScaleZ - 0.5) - 0.5) / fwidth(vWorldPosition.z / lineScaleZ);
    float lineMask = min(lineX, lineZ);
    float wireframe = 1.0 - smoothstep(0.0, 1.5, lineMask);
    
    finalColor = mix(finalColor * 0.3, finalColor * 2.0, wireframe);
    
    // 4. HOVER HIGHLIGHT: Bright ring/glow around hovered node's peak
    if (uHoveredActive > 0.5) {
        float hoverDist = distance(vec2(vWorldPosition.x, vWorldPosition.z), vec2(uHoveredPos.x, uHoveredPos.z));
        
        // Bright glow near the hovered peak
        float glow = exp(-0.15 * hoverDist * hoverDist);
        
        // Pulsing ring
        float ring = smoothstep(2.5, 3.0, hoverDist) * (1.0 - smoothstep(3.0, 3.5, hoverDist));
        ring += smoothstep(4.5, 5.0, hoverDist) * (1.0 - smoothstep(5.0, 5.5, hoverDist));
        float pulse = 0.5 + 0.5 * sin(uTime * 6.0);
        
        // Add white/cyan highlight
        vec3 highlightColor = vec3(0.5, 1.0, 1.0);
        finalColor += highlightColor * glow * 0.8;
        finalColor += highlightColor * ring * pulse * 0.4;
    }
    
    // 5. Edge fade
    float distToCenter = length(vWorldPosition.xz);
    float alpha = smoothstep(50.0, 30.0, distToCenter);

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

const WaveGrid = () => {
  const meshRef = useRef();
  const nodes = useStore(state => state.nodes);
  const setHoveredNode = useStore(state => state.setHoveredNode);
  const selectNode = useStore(state => state.selectNode);
  const isWaveAnimating = useStore(state => state.isWaveAnimating);

  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uWaveAnimating: { value: 1.0 },
    uNodePositions: { value: new Array(MAX_NODES).fill(null).map(() => new THREE.Vector3()) },
    uNodeHeights: { value: new Array(MAX_NODES).fill(0) },
    uNodeColors: { value: new Array(MAX_NODES).fill(null).map(() => new THREE.Color('#00f3ff')) },
    uNodeCount: { value: 0 },
    uHoveredPos: { value: new THREE.Vector3(0, 0, 0) },
    uHoveredActive: { value: 0.0 }
  }), []);

  // Find nearest node to a world point
  const findNearest = useCallback((worldPoint) => {
    const nodeList = Object.values(nodes);
    let nearest = null;
    let minDist = 8.0; // Max detection radius
    for (const node of nodeList) {
      const dx = worldPoint.x - node.position.x;
      const dz = worldPoint.z - node.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < minDist) {
        minDist = dist;
        nearest = node;
      }
    }
    return nearest;
  }, [nodes]);

  const handlePointerMove = useCallback((e) => {
    e.stopPropagation();
    const nearest = findNearest(e.point);
    if (nearest) {
      setHoveredNode(nearest.id);
      uniforms.uHoveredPos.value.set(nearest.position.x, 0, nearest.position.z);
      uniforms.uHoveredActive.value = 1.0;
    } else {
      setHoveredNode(null);
      uniforms.uHoveredActive.value = 0.0;
    }
  }, [findNearest, setHoveredNode, uniforms]);

  const handlePointerOut = useCallback(() => {
    setHoveredNode(null);
    uniforms.uHoveredActive.value = 0.0;
  }, [setHoveredNode, uniforms]);

  const handleClick = useCallback((e) => {
    e.stopPropagation();
    const nearest = findNearest(e.point);
    if (nearest) {
      selectNode(nearest.id);
    }
  }, [findNearest, selectNode]);

  useFrame((state) => {
    if (!meshRef.current) return;

    meshRef.current.material.uniforms.uTime.value = state.clock.getElapsedTime() * 0.3;
    meshRef.current.material.uniforms.uWaveAnimating.value = isWaveAnimating ? 1.0 : 0.0;

    const nodeList = Object.values(nodes);
    uniforms.uNodeCount.value = Math.min(nodeList.length, MAX_NODES);

    nodeList.slice(0, MAX_NODES).forEach((node, i) => {
      uniforms.uNodePositions.value[i].set(node.position.x, 0, node.position.z);
      uniforms.uNodeHeights.value[i] = node.currentHeight;

      // Neon Sector Colors
      let colorHex = '#00f3ff';
      if (node.sector === 'Tech') colorHex = '#a855f7';
      if (node.sector === 'Energy') colorHex = '#f59e0b';
      if (node.sector === 'Finance') colorHex = '#10b981';

      // Event overrides
      if (node.currentHeight > 2.0) colorHex = '#ffffff';
      if (node.currentHeight < -2.0) colorHex = '#ff0055';

      uniforms.uNodeColors.value[i].set(colorHex);
    });
  });

  return (
    <mesh
      ref={meshRef}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, -5, 0]}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      <planeGeometry args={[100, 100, 200, 200]} />
      <shaderMaterial
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent={true}
        side={THREE.DoubleSide}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
};

export default WaveGrid;
